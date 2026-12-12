import type { MetadataRoute } from "next";
import { SITE_URL } from "@/landing/links";

// Every crawler, search engines and AI assistants alike, may read the site.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
