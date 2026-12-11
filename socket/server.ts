import crypto from "crypto";
import http from "http";
import { Server } from "socket.io";
import { decode } from "next-auth/jwt";
import { prisma } from "../src/lib/prisma";
import { enforceRateLimitAsync } from "../src/lib/rate-limit";
import { startRedisSubscriber } from "../src/lib/redis";

const PORT = Number(process.env.SOCKET_PORT ?? "4000");
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const AUTH_SECRET = process.env.NEXTAUTH_SECRET ?? "";
const INTERNAL_SECRET = process.env.SOCKET_INTERNAL_SECRET ?? "";

if (process.env.NODE_ENV === "production" && AUTH_SECRET.length < 32) {
  throw new Error("NEXTAUTH_SECRET (>=32 chars) must be configured for socket service.");
}

function extractCookieToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";").map((p) => p.trim());
  for (const part of parts) {
    if (part.startsWith("next-auth.session-token=")) {
      return decodeURIComponent(part.slice("next-auth.session-token=".length));
    }
    if (part.startsWith("__Secure-next-auth.session-token=")) {
      return decodeURIComponent(
        part.slice("__Secure-next-auth.session-token=".length)
      );
    }
  }
  return null;
}

const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/internal/broadcast") {
    const provided = req.headers["x-internal-secret"];
    if (
      !INTERNAL_SECRET ||
      typeof provided !== "string" ||
      provided.length !== INTERNAL_SECRET.length ||
      !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(INTERNAL_SECRET))
    ) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Forbidden" }));
      return;
    }

    let raw = "";
    req.on("data", (chunk: Buffer) => {
      if (raw.length < 65536) raw += chunk.toString("utf8");
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(raw) as {
          conversationId?: string;
          message?: unknown;
        };
        if (parsed.conversationId && parsed.message) {
          io.to(`conv:${parsed.conversationId}`).emit("message:new", parsed.message);
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false }));
      }
    });
    return;
  }

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: true, service: "socket" }));
});

const io = new Server(server, {
  cors: {
    origin: APP_URL,
    credentials: true,
  },
});

io.use(async (socket, next) => {
  try {
    const tokenString =
      (socket.handshake.auth?.token as string | undefined) ||
      extractCookieToken(socket.handshake.headers.cookie);

    if (!tokenString || !AUTH_SECRET) {
      return next(new Error("Unauthorized socket connection"));
    }

    const decoded = await decode({
      token: tokenString,
      secret: AUTH_SECRET,
    });

    if (!decoded?.id || decoded.status === "SUSPENDED") {
      return next(new Error("Unauthorized socket user"));
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.id as string },
      select: { id: true, status: true, name: true },
    });
    if (!user || user.status === "SUSPENDED") {
      return next(new Error("Unauthorized or suspended socket user"));
    }

    socket.data.userId = user.id;
    socket.data.userName = user.name ?? (decoded.name as string | undefined) ?? "User";
    return next();
  } catch {
    return next(new Error("Socket authentication failed"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.userId as string;
  socket.join(`user:${userId}`);

  socket.on("conversation:join", async (conversationId: string) => {
    try {
      if (!conversationId) return;
      const member = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (!member) {
        socket.emit("error", { message: "Forbidden conversation room" });
        return;
      }
      socket.join(`conv:${conversationId}`);
    } catch {
      socket.emit("error", { message: "Failed to join conversation" });
    }
  });

  socket.on(
    "message:send",
    async (
      payload: { conversationId: string; body: string },
      ack?: (res: { ok: boolean; error?: string; message?: unknown }) => void
    ) => {
      try {
        await enforceRateLimitAsync(`socket_msg:${userId}`, 30, 60_000);
        const body = payload?.body?.trim();
        if (!payload?.conversationId || !body || body.length > 4000) {
          ack?.({ ok: false, error: "Invalid message payload" });
          return;
        }

        const member = await prisma.conversationMember.findUnique({
          where: {
            conversationId_userId: {
              conversationId: payload.conversationId,
              userId,
            },
          },
        });
        if (!member) {
          ack?.({ ok: false, error: "Forbidden" });
          return;
        }

        // Persist message before broadcasting
        const message = await prisma.message.create({
          data: {
            conversationId: payload.conversationId,
            senderId: userId,
            body,
          },
          include: {
            sender: { select: { id: true, name: true } },
          },
        });

        await prisma.conversation.update({
          where: { id: payload.conversationId },
          data: { updatedAt: new Date() },
        });

        io.to(`conv:${payload.conversationId}`).emit("message:new", message);
        ack?.({ ok: true, message });
      } catch {
        ack?.({ ok: false, error: "Failed to persist message" });
      }
    }
  );

  socket.on("typing:start", (conversationId: string) => {
    if (!conversationId || !socket.rooms.has(`conv:${conversationId}`)) return;
    socket.to(`conv:${conversationId}`).emit("typing:start", {
      conversationId,
      userId,
      userName: socket.data.userName,
    });
  });

  socket.on("typing:stop", (conversationId: string) => {
    if (!conversationId || !socket.rooms.has(`conv:${conversationId}`)) return;
    socket.to(`conv:${conversationId}`).emit("typing:stop", {
      conversationId,
      userId,
    });
  });
});

const redisSub = startRedisSubscriber("fm:chat", (raw) => {
  try {
    const parsed = JSON.parse(raw) as {
      conversationId?: string;
      message?: unknown;
    };
    if (parsed.conversationId && parsed.message) {
      io.to(`conv:${parsed.conversationId}`).emit("message:new", parsed.message);
    }
  } catch {
    // Ignore malformed pub/sub payloads
  }
});

server.listen(PORT, () => {
  console.log(`[SOCKET] Listening on port ${PORT}`);
});

function shutdown() {
  redisSub?.close();
  io.close(() => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
