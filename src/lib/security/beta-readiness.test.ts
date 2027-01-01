import { describe, expect, it } from "vitest";
import { classifyMatchScore } from "@/src/lib/matching/score-opportunity";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import {
  getConfiguredSupportInbox,
  isAccountDeleteConfirmed,
  isHoneypotTriggered,
} from "@/src/lib/security/beta-helpers";
import { isValidEmailAddress } from "@/src/lib/security/validation";
import { isAuthorizedWorkerRequest } from "@/src/lib/jobs/queue";

describe("BuildLead AI beta readiness & security invariants", () => {
  describe("classifyMatchScore", () => {
    it("classifies transparent match tiers accurately", () => {
      expect(classifyMatchScore(92)).toEqual({
        tier: "EXCELLENT",
        label: "Excellent match",
      });
      expect(classifyMatchScore(80)).toEqual({
        tier: "EXCELLENT",
        label: "Excellent match",
      });
      expect(classifyMatchScore(68)).toEqual({
        tier: "STRONG",
        label: "Strong match",
      });
      expect(classifyMatchScore(45)).toEqual({
        tier: "POSSIBLE",
        label: "Possible match",
      });
      expect(classifyMatchScore(22)).toEqual({
        tier: "LOW",
        label: "Low relevance",
      });
      expect(classifyMatchScore(null)).toEqual({
        tier: "UNSCORED",
        label: "Pending",
      });
    });
  });

  describe("PLAN_LIMITS single source of truth parity", () => {
    it("matches advertised planned beta pricing and server-enforced allowances", () => {
      expect(PLAN_LIMITS.FREE).toMatchObject({
        displayName: "Starter",
        monthlyPriceUsd: 9.99,
        maxBusinesses: 1,
        monthlyDiscoveryRuns: 60,
        dailyEmailLimit: 20,
        monthlyAiEmails: 600,
        monthlyAiEnrichments: 200,
      });

      expect(PLAN_LIMITS.PRO).toMatchObject({
        displayName: "Growth Pro",
        monthlyPriceUsd: 19.99,
        maxBusinesses: 2,
        monthlyDiscoveryRuns: 250,
        dailyEmailLimit: 50,
        monthlyAiEmails: 1500,
        monthlyAiEnrichments: 750,
      });

      expect(PLAN_LIMITS.ENTERPRISE).toMatchObject({
        displayName: "Multi-Business Scale",
        monthlyPriceUsd: 39.99,
        maxBusinesses: 4,
        monthlyDiscoveryRuns: 1000,
        dailyEmailLimit: 100,
        monthlyAiEmails: 3000,
        monthlyAiEnrichments: 2500,
      });
    });
  });

  describe("account deletion & contact form safeguards", () => {
    it("requires exact DELETE_MY_ACCOUNT confirmation token", () => {
      expect(isAccountDeleteConfirmed(null)).toBe(false);
      expect(isAccountDeleteConfirmed({})).toBe(false);
      expect(isAccountDeleteConfirmed({ confirmDelete: "delete" })).toBe(false);
      expect(
        isAccountDeleteConfirmed({ confirmDelete: "DELETE_MY_ACCOUNT" })
      ).toBe(true);
    });

    it("detects contact form honeypot bot submissions", () => {
      expect(isHoneypotTriggered({ website: "" })).toBe(false);
      expect(isHoneypotTriggered({})).toBe(false);
      expect(isHoneypotTriggered({ website: "https://spam.example" })).toBe(
        true
      );
    });

    it("never invents a support email when env variables are unset", () => {
      expect(getConfiguredSupportInbox({})).toBeNull();
      expect(
        getConfiguredSupportInbox({ SUPPORT_EMAIL: "not-valid" })
      ).toBeNull();
      expect(
        getConfiguredSupportInbox({ SUPPORT_EMAIL: "support@company.com" })
      ).toBe("support@company.com");
    });
  });

  describe("worker authentication & input validation", () => {
    it("rejects missing, empty, or mismatched worker bearer tokens", () => {
      expect(isAuthorizedWorkerRequest(null, "super-secret")).toBe(false);
      expect(isAuthorizedWorkerRequest("Bearer wrong", "super-secret")).toBe(
        false
      );
      expect(isAuthorizedWorkerRequest("Bearer super-secret", "")).toBe(false);
      expect(
        isAuthorizedWorkerRequest("Bearer super-secret", "super-secret")
      ).toBe(true);
    });

    it("validates business email addresses strictly", () => {
      expect(isValidEmailAddress("procurement@hotelgroup.com")).toBe(true);
      expect(isValidEmailAddress("not-an-email")).toBe(false);
      expect(isValidEmailAddress("bad@")).toBe(false);
      expect(isValidEmailAddress("")).toBe(false);
    });
  });
});
