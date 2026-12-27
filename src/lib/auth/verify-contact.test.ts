import { describe, expect, it } from "vitest";
import {
  generateOtpCode,
  getMessageOtpGatewayStatus,
  hashOtpCode,
  maskMobileNumber,
  normalizeMobileNumber,
  verifyOtpHash,
} from "./verify-contact";

describe("contact OTP verification helpers", () => {
  it("normalizes Indian 10-digit and international E.164 mobile numbers", () => {
    expect(normalizeMobileNumber("9876543210")).toBe("+919876543210");
    expect(normalizeMobileNumber("+91 98765-43210")).toBe("+919876543210");
    expect(normalizeMobileNumber("919876543210")).toBe("+919876543210");
    expect(normalizeMobileNumber("+1 (415) 555-2671")).toBe("+14155552671");
    expect(normalizeMobileNumber("12345")).toBeNull();
    expect(normalizeMobileNumber("")).toBeNull();
  });

  it("masks mobile numbers cleanly for display", () => {
    expect(maskMobileNumber("+919876543210")).toBe("+9198••••210");
  });

  it("generates 6-digit OTPs and verifies salted hashes safely", () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const salt = "0123456789abcdef";
    const hash = hashOtpCode(code, salt);
    expect(verifyOtpHash(code, salt, hash)).toBe(true);
    expect(verifyOtpHash("000000", salt, hash)).toBe(code === "000000");
  });

  it("detects configured SMS / WhatsApp message OTP gateways accurately", () => {
    const prevFast2Sms = process.env.FAST2SMS_API_KEY;
    const prevTwilioSid = process.env.TWILIO_ACCOUNT_SID;
    const prevTwilioToken = process.env.TWILIO_AUTH_TOKEN;
    const prevTwilioVerify = process.env.TWILIO_VERIFY_SERVICE_SID;

    try {
      delete process.env.TWILIO_ACCOUNT_SID;
      delete process.env.TWILIO_AUTH_TOKEN;
      delete process.env.TWILIO_VERIFY_SERVICE_SID;
      process.env.FAST2SMS_API_KEY = "test_fast2sms_key";

      const fast = getMessageOtpGatewayStatus();
      expect(fast.configured).toBe(true);
      expect(fast.provider).toBe("fast2sms");
      expect(fast.channel).toBe("sms");
    } finally {
      if (prevFast2Sms === undefined) delete process.env.FAST2SMS_API_KEY;
      else process.env.FAST2SMS_API_KEY = prevFast2Sms;
      if (prevTwilioSid === undefined) delete process.env.TWILIO_ACCOUNT_SID;
      else process.env.TWILIO_ACCOUNT_SID = prevTwilioSid;
      if (prevTwilioToken === undefined) delete process.env.TWILIO_AUTH_TOKEN;
      else process.env.TWILIO_AUTH_TOKEN = prevTwilioToken;
      if (prevTwilioVerify === undefined) delete process.env.TWILIO_VERIFY_SERVICE_SID;
      else process.env.TWILIO_VERIFY_SERVICE_SID = prevTwilioVerify;
    }
  });
});
