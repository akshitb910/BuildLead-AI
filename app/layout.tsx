import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import DynamicAmbientBackground from "@/components/ui/DynamicAmbientBackground";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BuildLead AI — Worldwide Autonomous B2B Project Discovery, Email & WhatsApp Outreach",
  description:
    "Continuously discover new and updated B2B projects worldwide, automatically find verified decision-maker emails and phone numbers, and send personalized Email & WhatsApp outreach with 30-day follow-ups.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative min-h-full flex flex-col">
        <DynamicAmbientBackground />
        {children}
      </body>
    </html>
  );
}
