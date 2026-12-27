import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import PwaRegistrar from "@/components/mobile/PwaRegistrar";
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

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://buildlead.akshitb.com"
).replace(/\/$/, "");

export const viewport: Viewport = {
  themeColor: "#050811",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "BuildLead AI — B2B Project Intelligence & Product-to-Project Matching",
    template: "%s | BuildLead AI",
  },
  description:
    "BuildLead AI helps manufacturers and B2B suppliers discover relevant projects, match their products with real opportunities, and reach potential customers with transparent outreach safeguards.",
  keywords: [
    "AI project discovery for manufacturers",
    "construction project leads",
    "B2B project intelligence",
    "product-to-project matching",
    "building materials lead generation",
  ],
  alternates: {
    canonical: "/",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BuildLead AI",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: APP_URL,
    siteName: "BuildLead AI",
    title: "BuildLead AI — Find Projects That Need Your Products",
    description:
      "Discover relevant commercial, hospitality, infrastructure, and real-estate projects, match your products by application and customer segment, and reach potential B2B buyers.",
  },
  twitter: {
    card: "summary_large_image",
    title: "BuildLead AI — B2B Project Intelligence & Opportunity Matching",
    description:
      "Find projects that need your products, match opportunities by application & customer segment, and manage responsible B2B outreach.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative min-h-full flex flex-col">
        <DynamicAmbientBackground />
        <PwaRegistrar />
        {children}
        <MobileBottomNav />
      </body>
    </html>
  );
}
