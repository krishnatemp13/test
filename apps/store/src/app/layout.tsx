import type { Metadata } from "next";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/montserrat";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ShopWithBNS", template: "%s | ShopWithBNS" },
  description: "Bhatia Novelty Store, Nathdwara. Storefront foundation.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
