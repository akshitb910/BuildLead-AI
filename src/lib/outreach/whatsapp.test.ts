import { describe, expect, it } from "vitest";
import {
  buildWhatsAppClickToChatUrl,
  composeWhatsAppOutreachMessage,
  normalizeWhatsAppNumber,
} from "./whatsapp";

describe("WhatsApp outreach engine", () => {
  it("normalizes Indian and international mobile numbers and rejects toll-free", () => {
    expect(normalizeWhatsAppNumber("9354032954", "91")).toBe("919354032954");
    expect(normalizeWhatsAppNumber("093540-32954", "91")).toBe("919354032954");
    expect(normalizeWhatsAppNumber("+971 50 123 4567", "91")).toBe("971501234567");
    expect(normalizeWhatsAppNumber("1800-123-4567", "91")).toBeNull();
    expect(normalizeWhatsAppNumber("12345", "91")).toBeNull();
  });

  it("composes concise personalized WhatsApp messages without robotic desk greetings", () => {
    const msg = composeWhatsAppOutreachMessage({
      recipientName: "Procurement Desk",
      organizationName: "Prestige Group",
      projectName: "Prestige Tech Park Phase 2",
      businessName: "Elgres",
      usp: "Direct manufacturer of porcelain slabs with pan-India dispatch.",
      senderName: "Akshit Bansal",
      senderMobile: "9354032954",
    });

    expect(msg).toContain("Hello Prestige Group Team,");
    expect(msg).toContain("Elgres");
    expect(msg).toContain("Prestige Tech Park Phase 2");
    expect(msg).toContain("9354032954");
  });

  it("builds valid wa.me click-to-chat deep links", () => {
    const url = buildWhatsAppClickToChatUrl({
      phone: "+91 98765 43210",
      message: "Hello from Elgres!",
    });
    expect(url).toBe("https://wa.me/919876543210?text=Hello%20from%20Elgres!");
  });
});
