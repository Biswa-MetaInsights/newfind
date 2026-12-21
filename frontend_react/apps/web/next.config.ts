import type { NextConfig } from "next";

// Security headers on every page (issue #41). Deliberately no script-src/style-src
// policy yet: the no-flash theme script and Next's own inline bootstrap would
// need nonces first. What is here cannot break a page: it stops framing
// (clickjacking), MIME sniffing, plugin content, <base> hijacking, form posts to
// other sites, and full-URL referrers leaking to third parties.
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(self)" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    const upstream = process.env.NEWFIND_BACKEND_ORIGIN?.replace(/\/$/, "");
    return upstream
      ? [{ source: "/api/:path*", destination: `${upstream}/:path*` }]
      : [];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "picsum.photos" },
    ],
  },
};

export default nextConfig;
