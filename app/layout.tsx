import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import PwaRegistrar from "@/components/mobile/PwaRegistrar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://buildlead.akshitb.com"
).replace(/\/$/, "");

export const viewport: Viewport = {
  themeColor: "#080B14",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "BuildLead AI — B2B Project Intelligence & Opportunity Matching",
    template: "%s | BuildLead AI",
  },
  description:
    "BuildLead AI automatically discovers relevant B2B projects, matches them with your products, and researches publicly available business contacts.",
  keywords: [
    "AI project discovery for manufacturers",
    "construction project leads",
    "B2B project intelligence",
    "product-to-project matching",
    "building materials lead generation",
  ],
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BuildLead",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    url: APP_URL,
    siteName: "BuildLead AI",
    title: "BuildLead AI — Find the Projects. Discover the Buyers.",
    description:
      "Automatically discover relevant B2B projects, match them with your products, and research publicly available business contacts.",
  },
  twitter: {
    card: "summary_large_image",
    title: "BuildLead AI — B2B Project Intelligence & Opportunity Matching",
    description:
      "Find the projects. Discover the buyers. Build your B2B pipeline.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="relative flex min-h-full flex-col bg-[#080B14] text-[#F1F5F9]">
        <PwaRegistrar />
        {children}
        <MobileBottomNav />
      </body>
    </html>
  );
}
