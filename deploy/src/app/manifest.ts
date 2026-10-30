import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mercury Alliance",
    short_name: "Mercury",
    description: "Book your DLX e-scooter and manage your Mercury Alliance account.",
    start_url: "/member",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#e1251b",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
