import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/*/dashboard", "/*/admin", "/*/pet/", "/*/login", "/*/pin"] },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
  };
}
