import type { MetadataRoute } from "next";

/** Утсанд «нүүр дэлгэцэд нэмэх» боломж (PWA manifest). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Санал, санаачилгын цахим платформ — ШУТИС",
    short_name: "Санал, санаачилга",
    description: "ШУТИС-ийн санал, гомдол, нийтийн санаачилгын платформ",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0b2348",
    lang: "mn",
    icons: [
      { src: "/icon.png", sizes: "136x136", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
