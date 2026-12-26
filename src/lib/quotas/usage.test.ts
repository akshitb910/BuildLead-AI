import { describe, expect, it } from "vitest";
import { computeQuotaMetric, PLAN_LIMITS } from "./usage";

describe("SaaS quota calculations", () => {
  it("computes remaining and percentUsed accurately", () => {
    const metric = computeQuotaMetric(5, 25);
    expect(metric).toEqual({
      used: 5,
      limit: 25,
      remaining: 20,
      percentUsed: 20,
      exceeded: false,
    });
  });

  it("marks exceeded when used reaches or surpasses limit and clamps percentage to 100", () => {
    const exact = computeQuotaMetric(25, 25);
    expect(exact.exceeded).toBe(true);
    expect(exact.remaining).toBe(0);
    expect(exact.percentUsed).toBe(100);

    const over = computeQuotaMetric(40, 25);
    expect(over.exceeded).toBe(true);
    expect(over.remaining).toBe(0);
    expect(over.percentUsed).toBe(100);
  });

  it("defines strictly ascending limits across FREE, PRO, and ENTERPRISE plans", () => {
    expect(PLAN_LIMITS.FREE.monthlyDiscoveryRuns).toBeLessThan(
      PLAN_LIMITS.PRO.monthlyDiscoveryRuns
    );
    expect(PLAN_LIMITS.PRO.monthlyDiscoveryRuns).toBeLessThan(
      PLAN_LIMITS.ENTERPRISE.monthlyDiscoveryRuns
    );
  });
});
