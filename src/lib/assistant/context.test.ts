import { describe, expect, it } from "vitest";
import {
  buildFallbackAssistantReply,
  buildPersonalAiSystemPrompt,
  type WorkspaceSnapshot,
} from "./context";

const mockSnapshot: WorkspaceSnapshot = {
  userName: "Akshit Bansal",
  userEmail: "akshit.bansal0910@gmail.com",
  planName: "Scale Enterprise",
  dailyEmailLimit: 100,
  dailyEmailsUsed: 4,
  businesses: [
    {
      id: 9,
      name: "Elgres",
      industry: "Building Materials",
      location: "India",
      usp: "Factory-direct porcelain slabs with pan-India supply",
      primaryGoal: "Win hotel and commercial flooring orders",
      salesOffer: "Free sample kit and BOQ pricing",
      autopilotEnabled: true,
      autoSendAuthorized: true,
      autopilotFrequency: "EVERY_6_HOURS",
      worldwideDiscovery: true,
      whatsappAuthorized: false,
    },
  ],
  activeBusiness: {
    id: 9,
    name: "Elgres",
    industry: "Building Materials",
    location: "India",
    usp: "Factory-direct porcelain slabs with pan-India supply",
    primaryGoal: "Win hotel and commercial flooring orders",
    salesOffer: "Free sample kit and BOQ pricing",
    dealSize: "Rs 50L+",
    customOutreachDemands: "Mention 14-day pan-India dispatch",
    autoSendAuthorized: true,
    whatsappAuthorized: false,
    products: [
      {
        name: "Porcelain Tiles",
        category: "Flooring",
        applications: ["Commercial Flooring", "Wall Cladding"],
        customerSegments: ["Hotels", "Hospitals", "Developers"],
      },
    ],
    counts: {
      opportunities: 18,
      highMatches: 7,
      contactsWithEmail: 9,
      emailsSent: 12,
      emailsDraft: 3,
      emailsFailed: 0,
      replies: 2,
      readyDrafts: 2,
    },
    schedule: {
      enabled: true,
      frequency: "EVERY_6_HOURS",
      lastRunAt: "2026-12-27T06:00:00.000Z",
      nextRunAt: "2026-12-27T12:00:00.000Z",
    },
    diagnostics: {
      cronSecretConfigured: false,
      deliveryConfigured: true,
      autoSendReady: true,
      backgroundScheduleReady: false,
      blockers: ["CRON_SECRET is not set yet in Vercel & GitHub Actions Secrets."],
    },
    topOpportunities: [
      {
        projectName: "Grand Coastal Hotel Expansion",
        location: "Goa",
        score: 88,
        status: "QUALIFIED",
        contactEmail: "procurement@grandcoastal.example",
      },
    ],
  },
};

describe("Personal AI context & fallback", () => {
  it("grounds the system prompt in real workspace metrics and products", () => {
    const prompt = buildPersonalAiSystemPrompt(mockSnapshot);
    expect(prompt).toContain("Elgres");
    expect(prompt).toContain("Porcelain Tiles");
    expect(prompt).toContain("Grand Coastal Hotel Expansion");
    expect(prompt).toContain("Scale Enterprise");
    expect(prompt).toContain("CRON_SECRET");
  });

  it("explains exact autopilot blockers in fallback diagnostic responses", () => {
    const reply = buildFallbackAssistantReply(
      "Why are my emails not sending automatically?",
      mockSnapshot
    );
    expect(reply).toContain("Elgres");
    expect(reply).toContain("CRON_SECRET");
    expect(reply).toContain("12");
  });

  it("explains mobile app installation options in fallback responses", () => {
    const reply = buildFallbackAssistantReply(
      "How do I install the mobile app?",
      mockSnapshot
    );
    expect(reply).toContain("/mobile-app");
    expect(reply).toContain("Capacitor");
  });
});
