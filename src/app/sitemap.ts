import type { MetadataRoute } from "next";
import { getPublishedVehicles, SITE_URL, SNAPSHOT } from "@/lib/data";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date(SNAPSHOT.generated_at);
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/tower`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/parking/230`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/parking/250`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/parking/260`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/method`, lastModified, changeFrequency: "monthly", priority: 0.6 },
  ];

  const carRoutes: MetadataRoute.Sitemap = getPublishedVehicles().map((v) => ({
    url: `${SITE_URL}/cars/${v.slug}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  const questionRoutes: MetadataRoute.Sitemap = SNAPSHOT.questions.map((q) => ({
    url: `${SITE_URL}/questions/${q.slug}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.75,
  }));

  return [...staticRoutes, ...carRoutes, ...questionRoutes];
}
