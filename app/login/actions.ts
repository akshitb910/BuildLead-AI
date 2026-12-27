"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export async function verifyOtpSignInAction(input: {
  email: string;
  mobile: string;
  code: string;
  name?: string;
}): Promise<{ error?: string }> {
  try {
    await signIn("otp-verify", {
      email: input.email.trim().toLowerCase(),
      mobile: input.mobile.trim(),
      code: input.code.trim(),
      name: input.name?.trim() || "",
      redirectTo: "/dashboard",
    });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        error:
          "Invalid or expired 6-digit verification code. Please check your email and try again.",
      };
    }
    // Re-throw NEXT_REDIRECT so Next.js navigates to /dashboard
    throw error;
  }
}
