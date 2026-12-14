import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "نظام طلبات المطاعم", short_name: "طلبات المطعم", start_url: "/",
    display: "standalone", dir: "rtl", lang: "ar",
    background_color: "#fff8f1", theme_color: "#d84315",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
