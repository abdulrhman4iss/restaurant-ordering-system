import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CartProvider } from "@/lib/cart";
import "./globals.css";

export const metadata: Metadata = {
  title: "نظام طلبات المطاعم",
  description: "منيو تفاعلي وطلبات توصيل واستلام لأي مطعم",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
