import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['@libsql/client', '@napi-rs/canvas', 'pdfjs-dist'],
};

export default nextConfig;
