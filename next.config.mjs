// Everything the site loads comes from its own origin. Scripts and styles
// still need 'unsafe-inline': Next 14 inlines its bootstrap and the intro
// script in app/layout.tsx, and framer-motion writes inline styles. Inline
// event handlers are not used, so they stay blocked. The Vercel analytics
// scripts load from /_vercel on production; they need va.vercel-scripts.com
// only in development, or if a dsn is ever set. Dev also needs eval and a
// websocket for fast refresh, so the policy is only sent from production builds.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'none'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const security = [
  ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: csp }] : []),
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    // The optimizer is a public URL. Only what the pages ask for is allowed, so
    // nobody can use up the image quota with other sizes, qualities or files.
    qualities: [75],
    localPatterns: [
      { pathname: "/gallery/**", search: "" },
      { pathname: "/previews/**", search: "" },
    ],
  },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // Film frames are requested with ?v=<filmVersion> (lib/film.ts), which
      // changes with every render, so they can be cached for a year. Without
      // this Vercel serves public files with max-age=0 and a returning reader
      // revalidates all ~1,400 frames.
      {
        source: "/film/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Named by content (components/home/PencilPortrait.tsx).
      {
        source: "/portrait-strokes.:hash.bin",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Not versioned, so a replaced picture can take a day to reach a returning reader.
      ...["/papers/:path*", "/gallery/school/:path*", "/portrait-pencil.webp"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      })),
    ];
  },
};

export default nextConfig;
