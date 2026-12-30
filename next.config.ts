import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./lib/seo/security-headers";

// CLOUDFLARE=1 builds plain static pages into out/ for the Cloudflare preview. The API routes
// (route.ts, so left out by pageExtensions) are served by cloudflare/worker.ts instead.
const forCloudflare = process.env.CLOUDFLARE === "1";

const nextConfig: NextConfig = {
  ...(forCloudflare && { output: "export" as const, pageExtensions: ["tsx"] }),
  /* config options here */
  // The static export leaves these headers to out/_headers, see scripts/build-cloudflare.ts.
  ...(!forCloudflare && { headers: async () => [{ source: "/:path*", headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }] }),
  // Static export does not support these two; only the API routes use the cache.
  cacheComponents: !forCloudflare,
  partialPrefetching: !forCloudflare,
  images: {
    unoptimized: forCloudflare,
    // Wikipedia lead images in the Sky Explorer object pop-up.
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/**" },
      { protocol: "https", hostname: "thumb.wikimedia.org", pathname: "/wikipedia/**" },
    ],
  },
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
