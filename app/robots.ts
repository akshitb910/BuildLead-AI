import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://buildlead.akshitb.com"
  ).replace(/\/$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/login",
          "/pricing",
          "/contact",
          "/download",
          "/privacy",
          "/terms",
        ],
        disallow: [
          "/api/",
          "/dashboard",
          "/businesses/",
          "/onboarding",
          "/assistant",
          "/settings",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
