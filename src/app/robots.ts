import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/email";
import { isDemoAuth } from "@/lib/auth/mock-sso";

/**
 * Хайлтын системд зөвхөн нийтэд нээлттэй хуудсуудыг индекслүүлнэ.
 * Хаалттай суваг (санал, гомдол), самбарууд, нэвтрэлт хэзээ ч индекслэгдэхгүй.
 */
export default function robots(): MetadataRoute.Robots {
  const base = appUrl();
  // Туршилтын горимд жишээ өгөгдөл ШУТИС-ийн нэрээр хайлтад гарахгүй.
  if (isDemoAuth()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/initiatives/", "/results", "/stats", "/policy"],
      disallow: ["/requests", "/unit", "/moderation", "/admin", "/notifications", "/auth", "/api"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
