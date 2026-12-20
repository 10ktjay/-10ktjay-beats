import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["leaflet", "react-leaflet"],
  // Keep Tailwind on app CSS only — `foreign` = node_modules. Routing
  // leaflet/dist/leaflet.css through @tailwindcss/turbopack breaks tile panes.
  turbopack: {
    rules: {
      "*.css": {
        condition: { not: "foreign" },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
