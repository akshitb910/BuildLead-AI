import { describe, expect, it } from "vitest";
import { evaluateAutopilotReadiness } from "./diagnostics";

describe("evaluateAutopilotReadiness", () => {
  it("reports fully ready with zero blockers when all autonomous flags and secrets are configured", () => {
    const res = evaluateAutopilotReadiness({
      autopilotEnabled: true,
      autopilotMode: "FULL_AUTOPILOT",
      autoSendAuthorized: true,
      deliveryConfigured: true,
      cronSecretConfigured: true,
      dailyQuotaExceeded: false,
      dailyLimit: 100,
      scheduleEnabled: true,
    });

    expect(res.autoSendReady).toBe(true);
    expect(res.backgroundScheduleReady).toBe(true);
    expect(res.blockers).toEqual([]);
  });

  it("flags missing CRON_SECRET while still allowing interactive auto-send", () => {
    const res = evaluateAutopilotReadiness({
      autopilotEnabled: true,
      autopilotMode: "FULL_AUTOPILOT",
      autoSendAuthorized: true,
      deliveryConfigured: true,
      cronSecretConfigured: false,
      dailyQuotaExceeded: false,
      dailyLimit: 20,
      scheduleEnabled: true,
    });

    expect(res.autoSendReady).toBe(true);
    expect(res.backgroundScheduleReady).toBe(false);
    expect(res.blockers.some((b) => b.includes("CRON_SECRET"))).toBe(true);
  });

  it("flags draft mode when autoSendAuthorized is false", () => {
    const res = evaluateAutopilotReadiness({
      autopilotEnabled: true,
      autopilotMode: "DRAFT_AND_NOTIFY",
      autoSendAuthorized: false,
      deliveryConfigured: true,
      cronSecretConfigured: true,
      dailyQuotaExceeded: false,
      dailyLimit: 20,
      scheduleEnabled: true,
    });

    expect(res.autoSendReady).toBe(false);
    expect(res.backgroundScheduleReady).toBe(false);
    expect(res.blockers.some((b) => b.includes("Turn ON Auto-Send"))).toBe(true);
  });
});
