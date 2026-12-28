import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "grammar·lee — Writing & Meaning Helper",
    short_name: "grammar·lee",
    description:
      "Simple grammar fixer and Malayalam ↔ English meaning double-checker for WhatsApp and Facebook.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f5f3",
    theme_color: "#0c0c0c",
    icons: [
      {
        src: "/icons/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
    share_target: {
      action: "/",
      method: "GET",
      params: {
        title: "title",
        text: "text",
      },
    },
  };
}
