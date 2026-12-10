import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { PUBLIC_STATUSES } from "@/lib/domain/initiatives";
import { appUrl } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Нийтэд нээлттэй хуудсууд ба санаачилгууд. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const initiatives = await prisma.initiative.findMany({
    where: { status: { in: PUBLIC_STATUSES } },
    select: { id: true, publishedAt: true },
    orderBy: { id: "desc" },
    take: 5000,
  });
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/results`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/stats`, changeFrequency: "daily", priority: 0.6 },
    { url: `${base}/policy`, changeFrequency: "monthly", priority: 0.5 },
    ...initiatives.map((i) => ({
      url: `${base}/initiatives/${i.id}`,
      lastModified: i.publishedAt ?? undefined,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
