import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { syncUser } from "@/src/lib/auth/sync-user";
import { verifyLoginOtpAndAuthenticate } from "@/src/lib/auth/verify-contact";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google,
    Credentials({
      id: "otp-verify",
      name: "Official Email & Mobile Verification",
      credentials: {
        email: { label: "Official Business Email", type: "email" },
        mobile: { label: "Mobile Number", type: "tel" },
        code: { label: "6-Digit Verification Code", type: "text" },
        name: { label: "Your Name", type: "text" },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === "string" ? credentials.email : "";
        const mobile =
          typeof credentials?.mobile === "string" ? credentials.mobile : "";
        const code =
          typeof credentials?.code === "string" ? credentials.code : "";
        const name =
          typeof credentials?.name === "string" ? credentials.name : undefined;

        if (!email || !mobile || !code) {
          return null;
        }

        try {
          return await verifyLoginOtpAndAuthenticate({
            email,
            mobile,
            code,
            name,
          });
        } catch (error) {
          console.error("OTP authentication error:", error);
          return null;
        }
      },
    }),
  ],

  pages: {
    signIn: "/login",
  },

  callbacks: {
    async signIn({ user, account }) {
      // Allow verified Official Email + Mobile OTP login
      if (
        account?.type === "credentials" ||
        account?.provider === "otp-verify" ||
        account?.provider === "credentials"
      ) {
        return Boolean(user?.email);
      }

      if (account?.provider !== "google" || !user.email) {
        console.error("Google account or email missing");
        return false;
      }

      try {
        const dbUser = await syncUser(user.email, user.name);
        console.log("Google user synchronized:", dbUser.id);
        return true;
      } catch (error) {
        console.error("DATABASE SYNC ERROR:", error);
        return false;
      }
    },

    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email;
      }
      if (user?.name) {
        token.name = user.name;
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user && typeof token.email === "string") {
        session.user.email = token.email;
      }
      if (session.user && typeof token.name === "string") {
        session.user.name = token.name;
      }
      return session;
    },
  },
});