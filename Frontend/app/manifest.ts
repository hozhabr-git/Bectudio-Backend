import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bextudio Platform",
    short_name: "Bextudio",
    description: "Bextudio brand workspace",
    start_url: "/home",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/square-sign.png",
        sizes: "any",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/square-sign-01.png",
        sizes: "any",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
