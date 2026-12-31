import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // D46: document upload up to 4 MB (lib/documents/extract.ts). The default is 1 MB; Vercel itself refuses
    // request bodies over about 4.5 MB, so this is the most that can work there, with room for form overhead.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // Security headers on every page (audit L2): no framing by other sites (stops clickjacking on Approve and Send; same-site frames stay allowed for width testing),
  // no MIME sniffing, and no full URLs (with client tokens) leaked in the Referer header.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      { source: "/p/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
