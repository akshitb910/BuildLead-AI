import { describe, expect, it } from "vitest";
import {
  computeQuotaMetric,
  isEnterpriseOwnerEmail,
  PLAN_LIMITS,
} from "./usage";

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
    const exact = computeQuotaMetric(20, 20);
    expect(exact.exceeded).toBe(true);
    expect(exact.remaining).toBe(0);
    expect(exact.percentUsed).toBe(100);

    const over = computeQuotaMetric(40, 20);
    expect(over.exceeded).toBe(true);
    expect(over.remaining).toBe(0);
    expect(over.percentUsed).toBe(100);
  });

  it("defines 20/50/100 emails/day, 1/2/4 businesses, and $29.99/$49.99/$79.99 pricing", () => {
    expect(PLAN_LIMITS.FREE.displayName).toBe("Starter");
    expect(PLAN_LIMITS.FREE.dailyEmailLimit).toBe(20);
    expect(PLAN_LIMITS.FREE.maxBusinesses).toBe(1);
    expect(PLAN_LIMITS.FREE.monthlyPriceUsd).toBe(29.99);

    expect(PLAN_LIMITS.PRO.displayName).toBe("Growth Pro");
    expect(PLAN_LIMITS.PRO.dailyEmailLimit).toBe(50);
    expect(PLAN_LIMITS.PRO.maxBusinesses).toBe(2);
    expect(PLAN_LIMITS.PRO.monthlyPriceUsd).toBe(49.99);

    expect(PLAN_LIMITS.ENTERPRISE.displayName).toBe("Multi-Business Scale");
    expect(PLAN_LIMITS.ENTERPRISE.dailyEmailLimit).toBe(100);
    expect(PLAN_LIMITS.ENTERPRISE.maxBusinesses).toBe(4);
    expect(PLAN_LIMITS.ENTERPRISE.monthlyPriceUsd).toBe(79.99);
  });

  it("grants max Multi-Business Scale plan to owner account email", () => {
    expect(isEnterpriseOwnerEmail("akshit.bansal0910@gmail.com")).toBe(true);
    expect(isEnterpriseOwnerEmail("AKSHIT.BANSAL0910@GMAIL.COM")).toBe(true);
    expect(isEnterpriseOwnerEmail("customer@othercompany.com")).toBe(false);
  });
});
