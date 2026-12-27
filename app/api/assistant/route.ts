import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { generateAiText } from "@/src/lib/ai/provider";
import {
  buildFallbackAssistantReply,
  buildPersonalAiSystemPrompt,
  ensureAssistantMessagesTable,
  type AssistantMessageRecord,
  type WorkspaceSnapshot,
} from "@/src/lib/assistant/context";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import {
  evaluateAutopilotReadiness,
  isCronSecretConfigured,
} from "@/src/lib/autopilot/diagnostics";
import { runAutopilotForBusiness } from "@/src/lib/autopilot/run-autopilot";
import {
  getAutopilotIntervalHours,
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";

export const maxDuration = 60;

const assistantRateWindow = new Map<number, { count: number; resetAt: number }>();

function checkAssistantRateLimit(userId: number, maxPerMinute = 30): boolean {
  const now = Date.now();
  const entry = assistantRateWindow.get(userId);
  if (!entry || now > entry.resetAt) {
    assistantRateWindow.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) return false;
  entry.count += 1;
  return true;
}

async function loadWorkspaceSnapshot(
  user: { id: number; email: string; name: string | null },
  requestedBusinessId?: number | null
): Promise<WorkspaceSnapshot> {
  const [bizRes, dailyQuota] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      industry: string;
      location: string;
      description: string | null;
    }>(
      `
      SELECT "id", "name", "industry", "location", "description"
      FROM "business"
      WHERE "userId" = $1
      ORDER BY "createdAt" DESC, "id" DESC
      `,
      [user.id]
    ),
    getUserDailyEmailQuota(user.id),
  ]);

  const businesses = bizRes.rows.map((b) => {
    const bp = parseBusinessBlueprint(b.description);
    return {
      id: b.id,
      name: b.name,
      industry: b.industry,
      location: b.location,
      usp: bp.usp,
      primaryGoal: bp.primaryGoal,
      salesOffer: bp.salesOffer,
      dealSize: bp.dealSize,
      customOutreachDemands: bp.customOutreachDemands,
      autopilotEnabled: bp.autopilotEnabled,
      autopilotMode: bp.autopilotMode,
      autoSendAuthorized: bp.autoSendAuthorized,
      autopilotFrequency: bp.autopilotFrequency,
      worldwideDiscovery: bp.worldwideDiscovery,
      whatsappAuthorized: bp.whatsappAuthorized,
    };
  });

  const selected =
    (requestedBusinessId
      ? businesses.find((b) => b.id === requestedBusinessId)
      : undefined) ?? businesses[0];

  let activeBusiness: WorkspaceSnapshot["activeBusiness"] = null;

  if (selected) {
    const [productsRes, oppCountsRes, emailCountsRes, scheduleRes, topOppsRes] =
      await Promise.all([
        pool.query<{
          name: string;
          category: string | null;
          applications: string[];
          customerSegments: string[];
        }>(
          `
          SELECT "name", "category", "applications", "customerSegments"
          FROM "product"
          WHERE "businessId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 15
          `,
          [selected.id]
        ),
        pool.query<{
          total: number;
          highMatches: number;
          contactsWithEmail: number;
        }>(
          `
          SELECT
            COUNT(*)::int AS "total",
            COUNT(*) FILTER (WHERE COALESCE(o."relevanceScore", 0) >= 65)::int AS "highMatches",
            COUNT(*) FILTER (
              WHERE c."email" IS NOT NULL
                AND c."email" LIKE '%@%.%'
                AND lower(c."email") <> 'recipient@example.com'
            )::int AS "contactsWithEmail"
          FROM "opportunity" o
          LEFT JOIN "contact" c ON c."id" = o."contactId"
          WHERE o."businessId" = $1
          `,
          [selected.id]
        ),
        pool.query<{
          sent: number;
          draft: number;
          failed: number;
          readyDrafts: number;
          replies: number;
        }>(
          `
          SELECT
            COUNT(*) FILTER (WHERE e."status" = 'SENT')::int AS "sent",
            COUNT(*) FILTER (WHERE e."status" = 'DRAFT')::int AS "draft",
            COUNT(*) FILTER (WHERE e."status" = 'FAILED')::int AS "failed",
            COUNT(*) FILTER (
              WHERE e."status" = 'DRAFT'
                AND e."toEmail" LIKE '%@%.%'
                AND lower(e."toEmail") <> 'recipient@example.com'
            )::int AS "readyDrafts",
            (
              SELECT COUNT(*)::int
              FROM "emailReply" r
              INNER JOIN "email" em ON em."id" = r."emailId"
              INNER JOIN "emailAccount" ea2 ON ea2."id" = em."emailAccountId"
              WHERE ea2."businessId" = $1
            ) AS "replies"
          FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          WHERE ea."businessId" = $1
          `,
          [selected.id]
        ),
        pool.query<{
          enabled: boolean;
          frequency: string;
          lastRunAt: string | null;
          nextRunAt: string | null;
        }>(
          `
          SELECT "enabled", "frequency", "lastRunAt", "nextRunAt"
          FROM "discoverySchedule"
          WHERE "businessId" = $1
          LIMIT 1
          `,
          [selected.id]
        ),
        pool.query<{
          projectName: string;
          location: string | null;
          score: number | null;
          status: string;
          contactEmail: string | null;
        }>(
          `
          SELECT
            p."name" AS "projectName",
            p."location",
            o."relevanceScore" AS "score",
            o."status",
            c."email" AS "contactEmail"
          FROM "opportunity" o
          INNER JOIN "project" p ON p."id" = o."projectId"
          LEFT JOIN "contact" c ON c."id" = o."contactId"
          WHERE o."businessId" = $1
          ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC
          LIMIT 8
          `,
          [selected.id]
        ),
      ]);

    const scheduleRow = scheduleRes.rows[0] ?? null;
    const diagnostics = evaluateAutopilotReadiness({
      autopilotEnabled: selected.autopilotEnabled,
      autopilotMode: selected.autopilotMode,
      autoSendAuthorized: selected.autoSendAuthorized,
      deliveryConfigured: isEmailDeliveryConfigured(),
      cronSecretConfigured: isCronSecretConfigured(),
      dailyQuotaExceeded: dailyQuota.dailyEmailsSent.exceeded,
      dailyLimit: dailyQuota.dailyEmailsSent.limit,
      scheduleEnabled: scheduleRow ? scheduleRow.enabled : selected.autopilotEnabled,
    });

    activeBusiness = {
      id: selected.id,
      name: selected.name,
      industry: selected.industry,
      location: selected.location,
      usp: selected.usp,
      primaryGoal: selected.primaryGoal,
      salesOffer: selected.salesOffer,
      dealSize: selected.dealSize,
      customOutreachDemands: selected.customOutreachDemands,
      autoSendAuthorized: selected.autoSendAuthorized,
      whatsappAuthorized: selected.whatsappAuthorized,
      products: productsRes.rows,
      counts: {
        opportunities: oppCountsRes.rows[0]?.total ?? 0,
        highMatches: oppCountsRes.rows[0]?.highMatches ?? 0,
        contactsWithEmail: oppCountsRes.rows[0]?.contactsWithEmail ?? 0,
        emailsSent: emailCountsRes.rows[0]?.sent ?? 0,
        emailsDraft: emailCountsRes.rows[0]?.draft ?? 0,
        emailsFailed: emailCountsRes.rows[0]?.failed ?? 0,
        replies: emailCountsRes.rows[0]?.replies ?? 0,
        readyDrafts: emailCountsRes.rows[0]?.readyDrafts ?? 0,
      },
      schedule: scheduleRow,
      diagnostics,
      topOpportunities: topOppsRes.rows,
    };
  }

  return {
    userName: user.name || user.email.split("@")[0] || "there",
    userEmail: user.email,
    planName: dailyQuota.limits.displayName,
    dailyEmailLimit: dailyQuota.dailyEmailsSent.limit,
    dailyEmailsUsed: dailyQuota.dailyEmailsSent.used,
    businesses: businesses.map((b) => ({
      id: b.id,
      name: b.name,
      industry: b.industry,
      location: b.location,
      usp: b.usp,
      primaryGoal: b.primaryGoal,
      salesOffer: b.salesOffer,
      autopilotEnabled: b.autopilotEnabled,
      autoSendAuthorized: b.autoSendAuthorized,
      autopilotFrequency: b.autopilotFrequency,
      worldwideDiscovery: b.worldwideDiscovery,
      whatsappAuthorized: b.whatsappAuthorized,
    })),
    activeBusiness,
  };
}

async function getThreadMessages(
  userId: number,
  businessId: number | null
): Promise<AssistantMessageRecord[]> {
  await ensureAssistantMessagesTable();
  const res = await pool.query<AssistantMessageRecord>(
    `
    SELECT "id", "role", "content", "metadata", "createdAt"
    FROM "assistantMessage"
    WHERE "userId" = $1
      AND (($2::int IS NULL AND "businessId" IS NULL) OR "businessId" = $2)
    ORDER BY "createdAt" ASC, "id" ASC
    LIMIT 60
    `,
    [userId, businessId]
  );
  return res.rows;
}

async function saveMessage(params: {
  userId: number;
  businessId: number | null;
  role: "user" | "assistant";
  content: string;
  metadata?: Record<string, unknown>;
}): Promise<AssistantMessageRecord> {
  await ensureAssistantMessagesTable();
  const res = await pool.query<AssistantMessageRecord>(
    `
    INSERT INTO "assistantMessage" ("userId", "businessId", "role", "content", "metadata")
    VALUES ($1, $2, $3, $4, $5)
    RETURNING "id", "role", "content", "metadata", "createdAt"
    `,
    [
      params.userId,
      params.businessId,
      params.role,
      params.content,
      params.metadata ? JSON.stringify(params.metadata) : null,
    ]
  );
  return res.rows[0];
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await getUserByEmail(session.user.email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const rawBizId = Number(url.searchParams.get("businessId"));
  const requestedBusinessId =
    Number.isInteger(rawBizId) && rawBizId > 0 ? rawBizId : null;

  const snapshot = await loadWorkspaceSnapshot(user, requestedBusinessId);
  const threadBusinessId = snapshot.activeBusiness?.id ?? null;
  const messages = await getThreadMessages(user.id, threadBusinessId);

  return NextResponse.json({
    workspace: snapshot,
    messages,
  });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await getUserByEmail(session.user.email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (!checkAssistantRateLimit(user.id, 30)) {
    return NextResponse.json(
      { error: "Too many messages. Please wait a few seconds and try again." },
      { status: 429 }
    );
  }

  let body: {
    message?: string;
    businessId?: number;
    action?: "run_autopilot" | "enable_autosend";
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const requestedBusinessId =
    typeof body.businessId === "number" && Number.isInteger(body.businessId) && body.businessId > 0
      ? body.businessId
      : null;

  const snapshot = await loadWorkspaceSnapshot(user, requestedBusinessId);
  const activeBiz = snapshot.activeBusiness;
  const threadBusinessId = activeBiz?.id ?? null;

  // 1-Click Workspace Actions triggered directly from Personal AI Chat
  if (body.action === "enable_autosend") {
    if (!activeBiz) {
      return NextResponse.json(
        { error: "Create a business first before enabling Auto-Send." },
        { status: 400 }
      );
    }

    const bizRow = await pool.query<{ description: string | null }>(
      `SELECT "description" FROM "business" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
      [activeBiz.id, user.id]
    );
    const currentBp = parseBusinessBlueprint(bizRow.rows[0]?.description);
    const updatedBp = {
      ...currentBp,
      autopilotEnabled: true,
      autopilotMode: "FULL_AUTOPILOT" as const,
      autoSendAuthorized: true,
      worldwideDiscovery: true,
    };
    await pool.query(
      `UPDATE "business" SET "description" = $1 WHERE "id" = $2 AND "userId" = $3`,
      [serializeBusinessBlueprint(updatedBp), activeBiz.id, user.id]
    );
    const intervalHours = getAutopilotIntervalHours(updatedBp.autopilotFrequency);
    const nextRun = new Date(Date.now() + intervalHours * 3600_000);
    await pool.query(
      `
      INSERT INTO "discoverySchedule"
        ("businessId", "enabled", "frequency", "minNotifyScore", "nextRunAt", "updatedAt")
      VALUES ($1, true, $2, $3, $4, NOW())
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "enabled" = true,
        "frequency" = EXCLUDED."frequency",
        "nextRunAt" = EXCLUDED."nextRunAt",
        "updatedAt" = NOW()
      `,
      [activeBiz.id, updatedBp.autopilotFrequency, updatedBp.minAutopilotScore, nextRun.toISOString()]
    );

    const userMsg = await saveMessage({
      userId: user.id,
      businessId: threadBusinessId,
      role: "user",
      content: `Turn ON automatic live sending for ${activeBiz.name}`,
    });

    const refreshed = await loadWorkspaceSnapshot(user, activeBiz.id);
    const remainingBlockers = refreshed.activeBusiness?.diagnostics.blockers ?? [];
    const assistantText = [
      `Automatic live sending is now **ON** for **${activeBiz.name}**!`,
      "",
      `• **Schedule:** ${updatedBp.autopilotFrequency.replace(/_/g, " ")} (Worldwide Radar enabled)`,
      `• **30-Day Follow-Ups:** ${updatedBp.followUpEnabled ? "Active (stops automatically on reply)" : "Paused"}`,
      ...(remainingBlockers.length > 0
        ? [
            "",
            "**One remaining server item for 24/7 closed-browser runs:**",
            ...remainingBlockers.map((b) => `• ${b}`),
          ]
        : [
            "",
            "Everything is armed for 24/7 hands-free discovery & email delivery!",
          ]),
    ].join("\n");

    const assistantMsg = await saveMessage({
      userId: user.id,
      businessId: threadBusinessId,
      role: "assistant",
      content: assistantText,
      metadata: { action: "enable_autosend" },
    });

    return NextResponse.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      workspace: refreshed,
    });
  }

  if (body.action === "run_autopilot") {
    if (!activeBiz) {
      return NextResponse.json(
        { error: "Create a business first before running Autopilot." },
        { status: 400 }
      );
    }

    const userMsg = await saveMessage({
      userId: user.id,
      businessId: threadBusinessId,
      role: "user",
      content: `Run global project discovery & auto-send emails now for ${activeBiz.name}`,
    });

    // Authorize full autopilot when explicitly triggered by the user
    const bizRow = await pool.query<{ description: string | null }>(
      `SELECT "description" FROM "business" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
      [activeBiz.id, user.id]
    );
    const currentBp = parseBusinessBlueprint(bizRow.rows[0]?.description);
    if (!currentBp.autoSendAuthorized || currentBp.autopilotMode !== "FULL_AUTOPILOT") {
      await pool.query(
        `UPDATE "business" SET "description" = $1 WHERE "id" = $2 AND "userId" = $3`,
        [
          serializeBusinessBlueprint({
            ...currentBp,
            autopilotEnabled: true,
            autopilotMode: "FULL_AUTOPILOT",
            autoSendAuthorized: true,
          }),
          activeBiz.id,
          user.id,
        ]
      );
    }

    const run = await runAutopilotForBusiness({
      businessId: activeBiz.id,
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      trigger: "MANUAL",
    });

    const totalSent = run.emailsSent + run.followUpsSent;
    const reportLines = [
      `Completed an autonomous discovery & outreach cycle for **${activeBiz.name}** (Run #${run.runId}):`,
      "",
      `• **New Projects / ICP Targets Discovered:** ${run.projectsDiscovered}${run.projectsUpdated ? ` (+${run.projectsUpdated} updated)` : ""}`,
      `• **Decision-Maker Emails Found:** ${run.contactsFound}`,
      `• **Emails Sent Live:** ${totalSent}${run.draftsSweptSent ? ` (${run.draftsSweptSent} queued drafts swept)` : ""}`,
      `• **Custom Drafts Created:** ${run.emailsDrafted}`,
    ];
    if (run.actions.length > 0) {
      reportLines.push("", "**Top Actions Taken:**");
      for (const act of run.actions.slice(0, 5)) {
        reportLines.push(
          `• **${act.projectName}** — ${act.emailStatus}${act.contactEmail ? ` (${act.contactEmail})` : ""} · ${act.note}`
        );
      }
    }

    const assistantMsg = await saveMessage({
      userId: user.id,
      businessId: threadBusinessId,
      role: "assistant",
      content: reportLines.join("\n"),
      metadata: { action: "run_autopilot", runId: run.runId },
    });

    const refreshed = await loadWorkspaceSnapshot(user, activeBiz.id);
    return NextResponse.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      workspace: refreshed,
    });
  }

  // Standard Conversational Personal AI Message
  const rawMessage = typeof body.message === "string" ? body.message.trim() : "";
  if (!rawMessage || rawMessage.length > 4000) {
    return NextResponse.json(
      { error: "Please enter a question (up to 4,000 characters)." },
      { status: 400 }
    );
  }

  const history = await getThreadMessages(user.id, threadBusinessId);
  const recentHistory = history
    .slice(-10)
    .map((m) => `${m.role === "user" ? "User" : "Personal AI"}: ${m.content}`)
    .join("\n\n");

  const userMsg = await saveMessage({
    userId: user.id,
    businessId: threadBusinessId,
    role: "user",
    content: rawMessage,
  });

  const systemPrompt = buildPersonalAiSystemPrompt(snapshot);
  const fullUserPrompt = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nLatest user question:\n${rawMessage}`
    : rawMessage;

  let replyText = "";
  let modelUsed = "deterministic-fallback";

  try {
    const ai = await generateAiText({
      systemPrompt,
      userPrompt: fullUserPrompt,
      temperature: 0.4,
      timeoutMs: 25_000,
    });
    if (ai?.text) {
      replyText = ai.text;
      modelUsed = `${ai.provider}:${ai.model}`;
    }
  } catch (err) {
    console.warn("Personal AI LLM warning (falling back cleanly):", err);
  }

  if (!replyText) {
    replyText = buildFallbackAssistantReply(rawMessage, snapshot);
  }

  const assistantMsg = await saveMessage({
    userId: user.id,
    businessId: threadBusinessId,
    role: "assistant",
    content: replyText,
    metadata: { model: modelUsed },
  });

  return NextResponse.json({
    userMessage: userMsg,
    assistantMessage: assistantMsg,
    workspace: snapshot,
    model: modelUsed,
  });
}

export async function DELETE(request: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await getUserByEmail(session.user.email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await ensureAssistantMessagesTable();
  const url = new URL(request.url);
  const rawBizId = Number(url.searchParams.get("businessId"));
  const businessId =
    Number.isInteger(rawBizId) && rawBizId > 0 ? rawBizId : null;

  await pool.query(
    `
    DELETE FROM "assistantMessage"
    WHERE "userId" = $1
      AND (($2::int IS NULL AND "businessId" IS NULL) OR "businessId" = $2)
    `,
    [user.id, businessId]
  );

  return NextResponse.json({ cleared: true });
}
