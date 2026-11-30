import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pastikan Prisma tidak di-bundle ke Edge Runtime
  serverExternalPackages: ["@prisma/client", "prisma"],
};

export default nextConfig;
