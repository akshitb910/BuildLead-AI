import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { getUserContactProfile } from "@/src/lib/auth/verify-contact";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  buildWhatsAppClickToChatUrl,
  composeWhatsAppOutreachMessage,
  getBusinessWhatsAppStats,
  getWhatsAppProviderStatus,
  sendWhatsAppOutreach,
} from "@/src/lib/outreach/whatsapp";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { businessId } = await params;
  const access = await requireOwnedBusiness(businessId);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const blueprint = parseBusinessBlueprint(access.business.description);
  const stats = await getBusinessWhatsAppStats(access.business.id);

  return NextResponse.json({
    whatsapp: getWhatsAppProviderStatus(),
    whatsappAutoEnabled: blueprint.whatsappAutoEnabled,
    whatsappAuthorized: blueprint.whatsappAuthorized,
    whatsappSenderNumber: blueprint.whatsappSenderNumber || null,
    whatsappConsentAt: blueprint.whatsappConsentAt || null,
    defaultCountryCode: blueprint.whatsappDefaultCountryCode,
    totalSent: stats.sentCount,
    stats,
  });
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      opportunityId?: number;
      contactId?: number;
      phone?: string;
      recipientName?: string;
      organizationName?: string;
      projectName?: string;
      customMessage?: string;
    };

    const blueprint = parseBusinessBlueprint(access.business.description);

    let phone = typeof body.phone === "string" ? body.phone.trim() : "";
    let recipientName =
      typeof body.recipientName === "string" ? body.recipientName.trim() : "";
    let organizationName =
      typeof body.organizationName === "string"
        ? body.organizationName.trim()
        : "";
    let projectName =
      typeof body.projectName === "string" ? body.projectName.trim() : "";
    const opportunityId = Number(body.opportunityId);
    const contactId = Number(body.contactId);

    if (Number.isInteger(opportunityId) && opportunityId > 0) {
      const oppRes = await pool.query<{
        projectName: string;
        organizationName: string | null;
        fullName: string | null;
        phone: string | null;
      }>(
        `
        SELECT
          p."name" AS "projectName",
          org."name" AS "organizationName",
          c."fullName",
          c."phone"
        FROM "opportunity" o
        INNER JOIN "project" p ON p."id" = o."projectId"
        LEFT JOIN "organization" org ON org."id" = o."organizationId"
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        WHERE o."id" = $1 AND o."businessId" = $2
        LIMIT 1
        `,
        [opportunityId, access.business.id]
      );
      const row = oppRes.rows[0];
      if (row) {
        if (!projectName) projectName = row.projectName;
        if (!organizationName && row.organizationName) {
          organizationName = row.organizationName;
        }
        if (!recipientName && row.fullName) recipientName = row.fullName;
        if (!phone && row.phone) phone = row.phone;
      }
    }

    if (!phone && Number.isInteger(contactId) && contactId > 0) {
      const cRes = await pool.query<{
        fullName: string | null;
        phone: string | null;
        organizationName: string | null;
      }>(
        `
        SELECT c."fullName", c."phone", org."name" AS "organizationName"
        FROM "contact" c
        LEFT JOIN "organization" org ON org."id" = c."organizationId"
        WHERE c."id" = $1
          AND EXISTS (
            SELECT 1 FROM "opportunity" o
            WHERE o."businessId" = $2
              AND (o."contactId" = c."id" OR o."organizationId" = c."organizationId")
          )
        LIMIT 1
        `,
        [contactId, access.business.id]
      );
      const row = cRes.rows[0];
      if (row) {
        if (!phone && row.phone) phone = row.phone;
        if (!recipientName && row.fullName) recipientName = row.fullName;
        if (!organizationName && row.organizationName) {
          organizationName = row.organizationName;
        }
      }
    }

    if (!phone) {
      return NextResponse.json(
        {
          error:
            "No mobile or WhatsApp number was found for this lead yet. Run contact discovery or enter a number.",
        },
        { status: 400 }
      );
    }

    const contactProfile = await getUserContactProfile(access.user.id).catch(
      () => null
    );

    const message =
      typeof body.customMessage === "string" && body.customMessage.trim()
        ? body.customMessage.trim().slice(0, 1500)
        : composeWhatsAppOutreachMessage({
            recipientName: recipientName || null,
            organizationName: organizationName || null,
            projectName: projectName || null,
            businessName: access.business.name,
            businessIndustry: access.business.industry,
            usp: blueprint.usp || null,
            salesOffer: blueprint.salesOffer || null,
            senderName:
              blueprint.senderName ||
              contactProfile?.senderDisplayName ||
              access.user.name ||
              access.business.name,
            senderEmail: contactProfile?.officialEmail || access.user.email,
            senderMobile: contactProfile?.mobileNumber || null,
          });

    const providerStatus = getWhatsAppProviderStatus();

    if (providerStatus.configured) {
      const sendRes = await sendWhatsAppOutreach({
        phone,
        message,
        defaultCountryCode: blueprint.whatsappDefaultCountryCode,
      });

      if (sendRes.ok) {
        await recordAuditLog({
          userId: access.user.id,
          businessId: access.business.id,
          action: "WHATSAPP_OUTREACH_SENT",
          entityType: "Opportunity",
          entityId:
            Number.isInteger(opportunityId) && opportunityId > 0
              ? opportunityId
              : null,
          metadata: {
            provider: sendRes.provider,
            toDigits: sendRes.toDigits,
            messageId: sendRes.messageId ?? null,
            organizationName,
          },
        });
      }

      return NextResponse.json({
        sentAutomatically: sendRes.ok,
        provider: sendRes.provider,
        toDigits: sendRes.toDigits,
        messageId: sendRes.messageId ?? null,
        message,
        clickToChatUrl: sendRes.clickToChatUrl,
        error: sendRes.error ?? null,
      });
    }

    const clickToChatUrl = buildWhatsAppClickToChatUrl({
      phone,
      message,
      defaultCountryCode: blueprint.whatsappDefaultCountryCode,
    });

    if (!clickToChatUrl) {
      return NextResponse.json(
        { error: "This phone number is not a valid WhatsApp mobile number." },
        { status: 400 }
      );
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "WHATSAPP_CLICK_TO_CHAT_PREPARED",
      entityType: "Opportunity",
      entityId:
        Number.isInteger(opportunityId) && opportunityId > 0
          ? opportunityId
          : null,
      metadata: {
        organizationName,
        phone,
      },
    });

    return NextResponse.json({
      sentAutomatically: false,
      provider: "click_to_chat",
      message,
      clickToChatUrl,
    });
  } catch (error) {
    console.error("WhatsApp outreach failed:", error);
    return NextResponse.json(
      { error: "Failed to prepare or send WhatsApp outreach" },
      { status: 500 }
    );
  }
}
