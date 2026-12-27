import type { AutopilotMode } from "@/src/lib/business/blueprint";

export type AutopilotDiagnostics = {
  cronSecretConfigured: boolean;
  deliveryConfigured: boolean;
  autoSendReady: boolean;
  backgroundScheduleReady: boolean;
  blockers: string[];
};

export function isCronSecretConfigured(): boolean {
  return Boolean(process.env.CRON_SECRET?.trim());
}

/**
 * Evaluates whether a business can genuinely run 24/7 hands-free discovery and
 * live email sending, returning exact actionable blockers if anything is missing.
 */
export function evaluateAutopilotReadiness(params: {
  autopilotEnabled: boolean;
  autopilotMode: AutopilotMode;
  autoSendAuthorized: boolean;
  deliveryConfigured: boolean;
  cronSecretConfigured: boolean;
  dailyQuotaExceeded: boolean;
  dailyLimit: number;
  scheduleEnabled?: boolean;
}): AutopilotDiagnostics {
  const blockers: string[] = [];

  if (!params.deliveryConfigured) {
    blockers.push(
      "Email delivery provider (RESEND_API_KEY) is not configured on the server."
    );
  }
  if (!params.autopilotEnabled) {
    blockers.push("Autopilot schedule is paused for this business.");
  }
  if (!params.autoSendAuthorized || params.autopilotMode !== "FULL_AUTOPILOT") {
    blockers.push(
      "Automatic live sending is OFF (currently saving emails as drafts). Click 'Turn ON Auto-Send' to deliver emails automatically."
    );
  }
  if (!params.cronSecretConfigured) {
    blockers.push(
      "Server background cron secret (CRON_SECRET) is not set yet in Vercel & GitHub Actions Secrets — background runs when the browser is closed require CRON_SECRET."
    );
  }
  if (params.scheduleEnabled === false) {
    blockers.push("Recurring discovery schedule is disabled.");
  }
  if (params.dailyQuotaExceeded) {
    blockers.push(
      `Today's daily email cap (${params.dailyLimit}/day) has been reached. Automatic sending resumes tomorrow.`
    );
  }

  const autoSendReady =
    params.deliveryConfigured &&
    params.autopilotEnabled &&
    params.autoSendAuthorized &&
    params.autopilotMode === "FULL_AUTOPILOT" &&
    !params.dailyQuotaExceeded;

  const backgroundScheduleReady =
    autoSendReady &&
    params.cronSecretConfigured &&
    params.scheduleEnabled !== false;

  return {
    cronSecretConfigured: params.cronSecretConfigured,
    deliveryConfigured: params.deliveryConfigured,
    autoSendReady,
    backgroundScheduleReady,
    blockers,
  };
}
