import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

const appRoot = dirname(fileURLToPath(import.meta.url))
const localTestEval = process.env.NODE_ENV === "development" && process.env.HEGEVA_UI_TEST === "1" ? " 'unsafe-eval'" : ""

if (process.env.NODE_ENV === "development") {
  // Browser fixtures use local routes and must never connect to the live API.
  initOpenNextCloudflareForDev(process.env.HEGEVA_UI_TEST === "1" ? { remoteBindings: false } : undefined)
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: appRoot,
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(self)",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'${localTestEval} https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms https://*.clarity.ms https://app.usercase.io; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://www.google-analytics.com https://www.clarity.ms https://*.clarity.ms https://c.bing.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://hegevaai.co.uk https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.clarity.ms https://c.clarity.ms https://*.clarity.ms https://c.bing.com https://eu.i.posthog.com https://eu-assets.i.posthog.com https://app.usercase.io wss://app.usercase.io; frame-src 'self' https://checkout.stripe.com https://billing.stripe.com https://*.clarity.ms; upgrade-insecure-requests`,
          },
        ],
      },
    ]
  },
}

export default nextConfig
