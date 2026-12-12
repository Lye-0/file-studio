import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ファイル工房",
    short_name: "ファイル工房",
    lang: "ja",
    description: "端末内でファイル変換、画像編集、PDF編集、書類スキャン。",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f4f6fa",
    theme_color: "#275ec6",
    icons: [
      { src: "/app-192.png", sizes: "192x192", type: "image/png" },
      {
        src: "/app-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "書類スキャン", url: "/?tab=scan" },
      { name: "PDF編集", url: "/?tab=pdf" },
      { name: "画像編集", url: "/?tab=edit" },
    ],
  };
}
