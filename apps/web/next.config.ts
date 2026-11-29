import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The league shows a person's Google picture (GET /me/league avatarUrl).
  images: { remotePatterns: [new URL("https://lh3.googleusercontent.com/**")] },
  partialPrefetching: true,
  // The session's access token is tainted (src/auth/session.ts): handing it to a Client Component fails loudly.
  experimental: { taint: true },
  turbopack: {
    rules: {
      // CSS modules stay out: `as` would rename x.module.css to x.module.css.css, a global sheet,
      // and their classes would come out undefined. They hold no Tailwind, only tokens.
      "*.css": {
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
