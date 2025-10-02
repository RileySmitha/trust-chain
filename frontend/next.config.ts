import type { NextConfig } from "next";
import path from "path";

const envBasePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const normalizedBasePath = envBasePath && envBasePath !== "/" ? envBasePath : "";

let nextConfig: NextConfig = {
  reactStrictMode: false,
  turbopack: {},
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(__dirname, ".."),
  typescript: { ignoreBuildErrors: true },
};

if (normalizedBasePath) {
  nextConfig.basePath = normalizedBasePath as `/${string}`;
  (nextConfig as any).assetPrefix = normalizedBasePath;
}

export default nextConfig;


