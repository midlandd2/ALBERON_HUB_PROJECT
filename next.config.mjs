/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['@libsql/client', '@napi-rs/canvas', 'pdfjs-dist'],
};

export default nextConfig;
