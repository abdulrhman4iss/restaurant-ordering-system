import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { CartProvider } from "@/lib/cart";

const font = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], display: "swap" });
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "نظام طلبات المطاعم", template: "%s | نظام طلبات المطاعم" },
  description: "منيو تفاعلي وطلبات توصيل واستلام لأي مطعم — اطلب بدون تسجيل، والتحقق برقم الجوال أول مرة فقط.",
  applicationName: "نظام طلبات المطاعم",
  openGraph: { title: "نظام طلبات المطاعم", description: "منيو تفاعلي وطلبات توصيل واستلام لأي مطعم", locale: "ar_SA", type: "website" },
  twitter: { card: "summary", title: "نظام طلبات المطاعم", description: "منيو تفاعلي وطلبات توصيل واستلام لأي مطعم" },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fff8f1" }, { media: "(prefers-color-scheme: dark)", color: "#17110d" }],
};

// Apply the saved/system theme before first paint (no light/dark flash).
const themeScript = `(function(){try{var t=localStorage.getItem("ros_theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={font.className}>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
