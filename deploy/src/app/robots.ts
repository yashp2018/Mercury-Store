import type { MetadataRoute } from "next";

// Read APP_URL when the request comes in, not when the image is built.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/member", "/admin", "/outlet", "/api"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
