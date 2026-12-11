import net from "node:net";
import tls from "node:tls";

export interface RedisConnectionOptions {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db: number;
  useTls: boolean;
}

export function parseRedisUrl(rawUrl: string): RedisConnectionOptions | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "redis:" && parsed.protocol !== "rediss:") {
      return null;
    }
    const dbSegment = parsed.pathname.replace(/^\//, "");
    const db = dbSegment ? Number.parseInt(dbSegment, 10) : 0;
    return {
      host: parsed.hostname || "127.0.0.1",
      port: parsed.port ? Number.parseInt(parsed.port, 10) : 6379,
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      db: Number.isFinite(db) && db >= 0 ? db : 0,
      useTls: parsed.protocol === "rediss:",
    };
  } catch {
    return null;
  }
}

export function encodeRespCommand(args: Array<string | number>): Buffer {
  const parts: string[] = [`*${args.length}\r\n`];
  for (const arg of args) {
    const str = String(arg);
    const bytes = Buffer.byteLength(str, "utf8");
    parts.push(`$${bytes}\r\n${str}\r\n`);
  }
  return Buffer.from(parts.join(""), "utf8");
}

export type RespValue = string | number | null | RespValue[];

export function parseRespFrames(buffer: Buffer): {
  frames: RespValue[];
  rest: Buffer;
} {
  const frames: RespValue[] = [];
  let offset = 0;

  function parseOne(pos: number): { value: RespValue; next: number } | null {
    if (pos >= buffer.length) return null;
    const prefix = String.fromCharCode(buffer[pos]!);
    const lineEnd = buffer.indexOf("\r\n", pos + 1);
    if (lineEnd === -1) return null;
    const header = buffer.subarray(pos + 1, lineEnd).toString("utf8");

    if (prefix === "+") {
      return { value: header, next: lineEnd + 2 };
    }
    if (prefix === "-") {
      throw new Error(`Redis error: ${header}`);
    }
    if (prefix === ":") {
      return { value: Number.parseInt(header, 10), next: lineEnd + 2 };
    }
    if (prefix === "$") {
      const len = Number.parseInt(header, 10);
      if (len === -1) return { value: null, next: lineEnd + 2 };
      const bodyStart = lineEnd + 2;
      const bodyEnd = bodyStart + len;
      if (buffer.length < bodyEnd + 2) return null;
      return {
        value: buffer.subarray(bodyStart, bodyEnd).toString("utf8"),
        next: bodyEnd + 2,
      };
    }
    if (prefix === "*") {
      const count = Number.parseInt(header, 10);
      if (count === -1) return { value: null, next: lineEnd + 2 };
      const items: RespValue[] = [];
      let cursor = lineEnd + 2;
      for (let i = 0; i < count; i += 1) {
        const parsed = parseOne(cursor);
        if (!parsed) return null;
        items.push(parsed.value);
        cursor = parsed.next;
      }
      return { value: items, next: cursor };
    }
    throw new Error(`Unsupported RESP prefix: ${prefix}`);
  }

  while (offset < buffer.length) {
    const parsed = parseOne(offset);
    if (!parsed) break;
    frames.push(parsed.value);
    offset = parsed.next;
  }

  return { frames, rest: buffer.subarray(offset) };
}

function connectSocket(opts: RedisConnectionOptions, timeoutMs: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const onConnect = () => {
      sock.setTimeout(0);
      resolve(sock);
    };
    const sock = opts.useTls
      ? tls.connect({ host: opts.host, port: opts.port, servername: opts.host }, onConnect)
      : net.createConnection({ host: opts.host, port: opts.port }, onConnect);

    sock.setTimeout(timeoutMs, () => {
      sock.destroy(new Error("Redis connection timeout"));
    });
    sock.once("error", reject);
  });
}

/**
 * Executes a short batch of RESP2 commands over a single socket connection
 * (automatically handles AUTH / SELECT if configured in REDIS_URL).
 */
export async function runRedisPipeline(
  commands: Array<Array<string | number>>,
  timeoutMs: number = 1500
): Promise<RespValue[] | null> {
  const rawUrl = process.env.REDIS_URL?.trim();
  if (!rawUrl || commands.length === 0) return null;
  const opts = parseRedisUrl(rawUrl);
  if (!opts) return null;

  const preamble: Array<Array<string | number>> = [];
  if (opts.password) {
    if (opts.username) preamble.push(["AUTH", opts.username, opts.password]);
    else preamble.push(["AUTH", opts.password]);
  }
  if (opts.db > 0) {
    preamble.push(["SELECT", opts.db]);
  }

  const allCmds = [...preamble, ...commands];
  const expectedCount = allCmds.length;

  let socket: net.Socket | null = null;
  try {
    socket = await connectSocket(opts, timeoutMs);
    const activeSocket = socket;
    return await new Promise<RespValue[]>((resolve, reject) => {
      let buf = Buffer.alloc(0);
      const collected: RespValue[] = [];
      const timer = setTimeout(() => {
        activeSocket.destroy();
        reject(new Error("Redis pipeline timeout"));
      }, timeoutMs);

      activeSocket.on("data", (chunk: Buffer) => {
        try {
          buf = Buffer.concat([buf, chunk]);
          const parsed = parseRespFrames(buf);
          buf = Buffer.from(parsed.rest);
          collected.push(...parsed.frames);
          if (collected.length >= expectedCount) {
            clearTimeout(timer);
            activeSocket.end();
            resolve(collected.slice(preamble.length));
          }
        } catch (err) {
          clearTimeout(timer);
          activeSocket.destroy();
          reject(err);
        }
      });

      activeSocket.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });

      const payload = Buffer.concat(allCmds.map(encodeRespCommand));
      activeSocket.write(payload);
    });
  } catch {
    if (socket && !socket.destroyed) socket.destroy();
    return null;
  }
}

export async function redisIncrWithWindow(
  key: string,
  windowMs: number
): Promise<number | null> {
  const results = await runRedisPipeline([
    ["INCR", key],
    ["PEXPIRE", key, windowMs, "NX"],
  ]);
  if (!results || typeof results[0] !== "number") return null;
  return results[0];
}

export async function publishRedisMessage(
  channel: string,
  payload: unknown
): Promise<boolean> {
  const results = await runRedisPipeline([
    ["PUBLISH", channel, JSON.stringify(payload)],
  ]);
  return Boolean(results);
}

/**
 * Maintains a dedicated persistent RESP2 SUBSCRIBE socket for real-time fanout.
 */
export function startRedisSubscriber(
  channel: string,
  onMessage: (payload: string) => void
): { close: () => void } | null {
  const rawUrl = process.env.REDIS_URL?.trim();
  if (!rawUrl) return null;
  const opts = parseRedisUrl(rawUrl);
  if (!opts) return null;

  let closed = false;
  let activeSocket: net.Socket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = async () => {
    if (closed) return;
    try {
      const sock = await connectSocket(opts, 3000);
      activeSocket = sock;
      if (closed) {
        sock.destroy();
        return;
      }

      const initCmds: Array<Array<string | number>> = [];
      if (opts.password) {
        if (opts.username) initCmds.push(["AUTH", opts.username, opts.password]);
        else initCmds.push(["AUTH", opts.password]);
      }
      if (opts.db > 0) {
        initCmds.push(["SELECT", opts.db]);
      }
      initCmds.push(["SUBSCRIBE", channel]);

      let buf = Buffer.alloc(0);
      sock.on("data", (chunk: Buffer) => {
        try {
          buf = Buffer.concat([buf, chunk]);
          const parsed = parseRespFrames(buf);
          buf = Buffer.from(parsed.rest);
          for (const frame of parsed.frames) {
            if (
              Array.isArray(frame) &&
              frame[0] === "message" &&
              typeof frame[2] === "string"
            ) {
              onMessage(frame[2]);
            }
          }
        } catch {
          sock.destroy();
        }
      });

      sock.on("close", () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      });
      sock.on("error", () => {});

      sock.write(Buffer.concat(initCmds.map(encodeRespCommand)));
    } catch {
      if (!closed) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    }
  };

  void connect();

  return {
    close: () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activeSocket && !activeSocket.destroyed) {
        activeSocket.destroy();
      }
    },
  };
}
