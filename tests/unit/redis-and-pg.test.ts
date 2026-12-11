import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  encodeRespCommand,
  parseRedisUrl,
  parseRespFrames,
} from "@/lib/redis";
import {
  clearRateLimitBuckets,
  enforceRateLimitAsync,
} from "@/lib/rate-limit";
import { isPostgresDatasource } from "@/modules/payments/payment.service";

describe("Redis RESP2 & distributed rate-limit fallback", () => {
  it("parses valid redis and rediss connection URLs", () => {
    expect(parseRedisUrl("redis://default:secret@redis.internal:6380/2")).toEqual({
      host: "redis.internal",
      port: 6380,
      username: "default",
      password: "secret",
      db: 2,
      useTls: false,
    });
    expect(parseRedisUrl("rediss://cache.example.com")).toEqual({
      host: "cache.example.com",
      port: 6379,
      username: undefined,
      password: undefined,
      db: 0,
      useTls: true,
    });
    expect(parseRedisUrl("http://not-redis")).toBeNull();
  });

  it("encodes and parses RESP2 commands and responses cleanly", () => {
    const encoded = encodeRespCommand(["INCR", "rl:user1"]);
    expect(encoded.toString("utf8")).toBe("*2\r\n$4\r\nINCR\r\n$8\r\nrl:user1\r\n");

    const raw = Buffer.from("+OK\r\n:3\r\n$5\r\nhello\r\n*2\r\n$7\r\nmessage\r\n$4\r\nping\r\n");
    const parsed = parseRespFrames(raw);
    expect(parsed.rest.length).toBe(0);
    expect(parsed.frames).toEqual([
      "OK",
      3,
      "hello",
      ["message", "ping"],
    ]);
  });

  it("falls back safely to in-memory rate limit when REDIS_URL is unset", async () => {
    const prevRedis = process.env.REDIS_URL;
    delete process.env.REDIS_URL;
    clearRateLimitBuckets();
    try {
      await enforceRateLimitAsync("async-rl-test", 2, 10_000);
      await enforceRateLimitAsync("async-rl-test", 2, 10_000);
      await expect(
        enforceRateLimitAsync("async-rl-test", 2, 10_000)
      ).rejects.toThrow(/Too many requests/i);
    } finally {
      if (prevRedis !== undefined) process.env.REDIS_URL = prevRedis;
    }
  });
});

describe("PostgreSQL migration & datasource readiness", () => {
  it("detects PostgreSQL vs SQLite datasource URLs", () => {
    const prevDb = process.env.DATABASE_URL;
    try {
      process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/app";
      expect(isPostgresDatasource()).toBe(true);
      process.env.DATABASE_URL = "postgres://user:pass@db.example.com/prod";
      expect(isPostgresDatasource()).toBe(true);
      process.env.DATABASE_URL = "file:./dev.db";
      expect(isPostgresDatasource()).toBe(false);
    } finally {
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    }
  });

  it("contains valid PostgreSQL schema and initial SQL migration DDL", () => {
    const root = process.cwd();
    const pgSchema = fs.readFileSync(
      path.join(root, "prisma", "schema.postgresql.prisma"),
      "utf8"
    );
    expect(pgSchema).toContain('provider = "postgresql"');

    const migrationSql = fs.readFileSync(
      path.join(root, "prisma", "migrations-postgresql", "0001_init", "migration.sql"),
      "utf8"
    );
    const createdTables = migrationSql.match(/CREATE TABLE\s+"[^"]+"/g) ?? [];
    expect(createdTables.length).toBeGreaterThanOrEqual(28);
    expect(migrationSql).toContain('CREATE TABLE "User"');
    expect(migrationSql).toContain('CREATE TABLE "LedgerEntry"');
    expect(migrationSql).toContain('CREATE TABLE "OutboxEvent"');
  });
});
