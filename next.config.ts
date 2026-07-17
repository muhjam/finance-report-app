import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Paksa root ke folder finance-app (hindari deteksi root ke parent monorepo)
    root: process.cwd(),
  },
};

export default nextConfig;
