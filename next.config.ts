import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    // Server Actions reject bodies over 1 MB before the action can return a
    // form message. Profile photos are allowed up to 2 MB, plus multipart
    // overhead, so the cap sits above that. The form still blocks anything
    // larger before it is sent.
    serverActions: {
      bodySizeLimit: "3mb",
    },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // Pin to this app so a package-lock.json in a parent/home directory is not
    // inferred as the Turbopack root (which breaks env / watching).
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
