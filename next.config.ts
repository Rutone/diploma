import type { NextConfig } from "next";

/**
 * Аюулгүй байдлын HTTP толгойнууд (NFR-04).
 *
 * • frame-ancestors / X-Frame-Options — сайтыг өөр сайтын <iframe>-д
 *   оруулж, товчлуур дээр «хууран дарах» (clickjacking) халдлагаас хамгаална.
 * • nosniff — хөтөч файлын төрлийг таамаглахгүй.
 * • Referrer-Policy — хүсэлтийн дугаар бүхий хаягийг (жишээ нь /requests/12)
 *   гадны сайт руу дамжуулахгүй.
 * • Permissions-Policy — камер, микрофон, байршил хэрэггүй.
 * HTTPS-ийн HSTS-ийг Vercel өөрөө тавьдаг.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
