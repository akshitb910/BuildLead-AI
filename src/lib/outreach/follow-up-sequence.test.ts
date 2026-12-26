import { describe, expect, it } from "vitest";
import {
  composeFallbackFollowUpEmail,
  evaluateFollowUpEligibility,
} from "./follow-up-sequence";

describe("30-day daily follow-up sequence engine", () => {
  const day1 = new Date("2026-12-01T06:00:00Z");

  it("triggers daily follow-up after 24 hours when receiver has not replied", () => {
    const day2 = new Date("2026-12-02T06:00:00Z");
    const res = evaluateFollowUpEligibility({
      opportunityStatus: "CONTACTED",
      hasReply: false,
      sentCount: 1,
      firstSentAt: day1,
      lastSentAt: day1,
      durationDays: 30,
      intervalDays: 1,
      stopOnReply: true,
      now: day2,
    });

    expect(res.eligible).toBe(true);
    expect(res.reason).toBe("DUE");
    expect(res.dayNumber).toBe(2);
    expect(res.stepNumber).toBe(2);
  });

  it("stops immediately when the receiver has replied or opportunity is REPLIED/WON", () => {
    const day3 = new Date("2026-12-03T06:00:00Z");

    const byReply = evaluateFollowUpEligibility({
      opportunityStatus: "CONTACTED",
      hasReply: true,
      sentCount: 2,
      firstSentAt: day1,
      lastSentAt: new Date("2026-12-02T06:00:00Z"),
      durationDays: 30,
      intervalDays: 1,
      stopOnReply: true,
      now: day3,
    });
    expect(byReply.eligible).toBe(false);
    expect(byReply.reason).toBe("REPLIED_OR_CLOSED");

    const byStatus = evaluateFollowUpEligibility({
      opportunityStatus: "REPLIED",
      hasReply: false,
      sentCount: 2,
      firstSentAt: day1,
      lastSentAt: new Date("2026-12-02T06:00:00Z"),
      durationDays: 30,
      intervalDays: 1,
      stopOnReply: true,
      now: day3,
    });
    expect(byStatus.eligible).toBe(false);
    expect(byStatus.reason).toBe("REPLIED_OR_CLOSED");
  });

  it("completes and stops after 30 days / 30 emails sent", () => {
    const day31 = new Date("2026-12-31T06:00:00Z");
    const res = evaluateFollowUpEligibility({
      opportunityStatus: "CONTACTED",
      hasReply: false,
      sentCount: 30,
      firstSentAt: day1,
      lastSentAt: new Date("2026-12-30T06:00:00Z"),
      durationDays: 30,
      intervalDays: 1,
      stopOnReply: true,
      now: day31,
    });

    expect(res.eligible).toBe(false);
    expect(res.reason).toBe("SEQUENCE_COMPLETED");
  });

  it("waits when less than 22 hours have elapsed since the previous email", () => {
    const sixHoursLater = new Date("2026-12-01T12:00:00Z");
    const res = evaluateFollowUpEligibility({
      opportunityStatus: "CONTACTED",
      hasReply: false,
      sentCount: 1,
      firstSentAt: day1,
      lastSentAt: day1,
      durationDays: 30,
      intervalDays: 1,
      stopOnReply: true,
      now: sixHoursLater,
    });

    expect(res.eligible).toBe(false);
    expect(res.reason).toBe("WAIT_INTERVAL");
    expect(res.nextFollowUpAt).not.toBeNull();
  });

  it("composes polite Day 30 closing follow-up prefixed with Re:", () => {
    const email = composeFallbackFollowUpEmail({
      businessName: "Elgres",
      senderName: "Akshit",
      projectName: "Grand Hotel Bengaluru",
      previousSubject: "Porcelain Tiles for Grand Hotel Bengaluru",
      recipientName: "Rohan Mehta",
      organizationName: "Grand Hotels",
      stepNumber: 30,
      dayNumber: 30,
      durationDays: 30,
    });

    expect(email.subject).toBe("Re: Porcelain Tiles for Grand Hotel Bengaluru");
    expect(email.body).toContain("Hi Rohan,");
    expect(email.body).toContain("final check-in");
  });
});
