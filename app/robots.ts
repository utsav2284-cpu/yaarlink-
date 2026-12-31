import type { MetadataRoute } from "next";
import { SITE } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/account",
          // The whole admin surface, including setup and MFA routes. These are
          // not linked from public pages or the sitemap; a crawler that finds
          // one through a referrer or pasted link must not index it.
          "/admin",
          "/admin/",
          "/api/",
          "/dashboard",
          "/forgot-password",
          "/reset-password",
          "/verify-account-email",
          "/verify-email",
        ],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
