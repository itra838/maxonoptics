import type { NextConfig } from "next";

// CLOUDFLARE=1 builds plain static pages into out/ for the Cloudflare preview. The API routes
// (route.ts, so left out by pageExtensions) are served by cloudflare/worker.ts instead.
const forCloudflare = process.env.CLOUDFLARE === "1";

const nextConfig: NextConfig = {
  ...(forCloudflare && { output: "export" as const, pageExtensions: ["tsx"] }),
  /* config options here */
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
