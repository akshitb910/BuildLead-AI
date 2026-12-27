-- Additive migration: Customer Official Email & Mobile Number Verification
-- Non-destructive; safe to run multiple times.

CREATE TABLE IF NOT EXISTS "userContactProfile" (
  "userId" integer PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "officialEmail" text,
  "emailVerifiedAt" timestamptz,
  "mobileNumber" text,
  "mobileVerifiedAt" timestamptz,
  "senderDisplayName" text,
  "autoSendConsentAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "otpChallenge" (
  "id" serial PRIMARY KEY,
  "userId" integer REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "channel" text NOT NULL,
  "target" text NOT NULL,
  "mobileNumber" text,
  "codeHash" text NOT NULL,
  "salt" text NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "expiresAt" timestamptz NOT NULL,
  "consumedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_otpChallenge_target_channel"
  ON "otpChallenge" ("channel", "target", "createdAt" DESC);
