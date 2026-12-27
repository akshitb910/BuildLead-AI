import { describe, expect, it } from "vitest";
import {
  buildTimeBucketIdempotencyKey,
  computeNextRunAt,
  computeRetryBackoffMs,
  isAuthorizedWorkerRequest,
  normalizeIntervalMinutes,
} from "./queue";

describe("Durable Background Job Queue & Scheduler", () => {
  it("computes exponential retry backoff capped at 2 hours", () => {
    expect(computeRetryBackoffMs(1)).toBe(60_000);
    expect(computeRetryBackoffMs(2)).toBe(120_000);
    expect(computeRetryBackoffMs(3)).toBe(240_000);
    expect(computeRetryBackoffMs(4)).toBe(480_000);
    expect(computeRetryBackoffMs(20)).toBe(120 * 60_000);
  });

  it("generates deterministic idempotency keys within the same time bucket to prevent duplicate discovery runs", () => {
    const t1 = new Date("2026-12-27T10:02:00.000Z");
    const t2 = new Date("2026-12-27T10:12:00.000Z");
    const t3 = new Date("2026-12-27T10:20:00.000Z");

    const k1 = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: 9,
      bucketMinutes: 15,
      now: t1,
    });
    const k2 = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: 9,
      bucketMinutes: 15,
      now: t2,
    });
    const k3 = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: 9,
      bucketMinutes: 15,
      now: t3,
    });

    expect(k1).toBe(k2);
    expect(k3).not.toBe(k1);
  });

  it("isolates idempotency keys across multiple businesses running concurrently", () => {
    const now = new Date("2026-12-27T10:00:00.000Z");
    const biz1 = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: 1,
      bucketMinutes: 30,
      now,
    });
    const biz2 = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: 2,
      bucketMinutes: 30,
      now,
    });
    expect(biz1).not.toBe(biz2);
  });

  it("normalizes supported 15-minute to 24-hour intervals and advances nextRunAt cleanly", () => {
    expect(normalizeIntervalMinutes(15)).toBe(15);
    expect(normalizeIntervalMinutes(30)).toBe(30);
    expect(normalizeIntervalMinutes(60)).toBe(60);
    expect(normalizeIntervalMinutes(999)).toBe(30);

    const base = new Date("2026-12-27T10:00:00.000Z");
    const next15 = computeNextRunAt(15, base);
    expect(next15.toISOString()).toBe("2026-12-27T10:15:00.000Z");
  });

  it("rejects unauthorized worker requests and accepts exact Bearer CRON_SECRET", () => {
    expect(isAuthorizedWorkerRequest(null, "secret-123")).toBe(false);
    expect(isAuthorizedWorkerRequest("Bearer wrong", "secret-123")).toBe(false);
    expect(isAuthorizedWorkerRequest("Bearer secret-123", undefined)).toBe(false);
    expect(isAuthorizedWorkerRequest("Bearer secret-123", "secret-123")).toBe(true);
  });
});
