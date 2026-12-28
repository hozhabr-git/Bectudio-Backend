import type { NextConfig } from "next";

function supabaseStoragePattern() {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!value) return null;

  try {
    const url = new URL(value);
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";

    return {
      protocol: local ? ("http" as const) : ("https" as const),
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: "/storage/v1/object/sign/**",
    };
  } catch {
    return null;
  }
}

const storagePattern = supabaseStoragePattern();

const nextConfig: NextConfig = {
  // Local `npm run dev` uses a separate cache so a root-owned .next folder
  // cannot block Turbopack. Production builds keep the default .next directory.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Self-hosted image used by docker/app. Vercel ignores this output mode.
  output: "standalone",
  // Don't advertise the framework in responses.
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost", "*.localhost"],
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns: storagePattern ? [storagePattern] : [],
  },
  experimental: {
    proxyClientMaxBodySize: "256mb",
    serverActions: {
      bodySizeLimit: "256mb",
    },
  },
  serverExternalPackages: ["@higgsfield/client"],
  outputFileTracingIncludes: {
    "/api/brand-media/nazari/*": ["./assets/nazari/**/*"],
    "/*": [
      "./agent-skills/projects/**/*",
      "./agent-skills/skill-generator-instruction.md",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=(), payment=()",
          },
          {
            // Browsers ignore HSTS on plain HTTP (local dev), so this is safe
            // to send unconditionally; production always serves HTTPS.
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
