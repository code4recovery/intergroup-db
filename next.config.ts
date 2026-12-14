import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Sign-in moved from /login to the home page; keep old links (and ?expired=1) working.
  async redirects() {
    return [
      { source: "/login", destination: "/", permanent: false },
      // The app moved from its Fly address to its own domain: send old links there, path and query kept.
      {
        source: "/:path*",
        has: [{ type: "host", value: "intergroup-db.fly.dev" }],
        destination: "https://database.aasanjose.org/:path*",
        permanent: true,
      },
    ];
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
