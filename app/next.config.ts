import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "sharp"],
  output: "standalone",
  // Hide the Next.js dev "N" button: it covers the dashboard's phone tab bar during the demo.
  devIndicators: false,
};

export default nextConfig;
