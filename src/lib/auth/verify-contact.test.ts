import { describe, expect, it } from "vitest";
import {
  generateOtpCode,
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
});
