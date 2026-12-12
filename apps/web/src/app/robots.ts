import type { MetadataRoute } from "next";
import { SITE_URL } from "@/landing/links";

// AI assistants' crawlers, named so their access is explicit, not only implied by the rule for everyone.
const AI_CRAWLERS = ["GPTBot", "ClaudeBot", "Google-Extended", "PerplexityBot", "CCBot"];

// Every crawler, search engines and AI assistants alike, may read the site.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: "/" })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
