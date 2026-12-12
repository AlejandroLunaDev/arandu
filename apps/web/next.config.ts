import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The session's access token is tainted (src/auth/session.ts): handing it to a Client Component fails loudly.
  experimental: { taint: true },
  // No CSP yet: the 3D stage loads WebAssembly from blobs and the TV embeds YouTube, so one needs testing on its own.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=()" },
        ],
      },
    ];
  },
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
