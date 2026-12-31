import type { Metadata } from "next";
import localFont from "next/font/local";

import { siteOrigin } from "@/config/site";

import "./globals.css";

const outfit = localFont({
  src: "./fonts/outfit.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
});

const dmSans = localFont({
  src: "./fonts/dm-sans.woff2",
  variable: "--font-dm-sans",
  weight: "400 750",
  display: "swap",
});

const socialImage = {
  url: "/styleup/og-image.jpg",
  width: 1200,
  height: 630,
  alt: "StyleUp. Your Beauty World, Connected.",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: "StyleUp | Your Beauty World, Connected.",
  description:
    "Explore six Beauty Worlds, discover beauty professionals, and find inspiration for your next appointment.",
  icons: { icon: { url: "/styleup/favicon.svg", type: "image/svg+xml" } },
  openGraph: {
    type: "website",
    siteName: "StyleUp",
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    images: [socialImage],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${dmSans.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>{children}</body>
    </html>
  );
}
