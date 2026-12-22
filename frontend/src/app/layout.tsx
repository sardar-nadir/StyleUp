import type { Metadata } from "next";
import localFont from "next/font/local";

import "./globals.css";

const bodoniModa = localFont({
  src: "./fonts/bodoni-moda.woff2",
  variable: "--font-bodoni-moda",
  weight: "400 900",
  display: "swap",
});

const dmSans = localFont({
  src: "./fonts/dm-sans.woff2",
  variable: "--font-dm-sans",
  weight: "400 750",
  display: "swap",
});

export const metadata: Metadata = {
  title: "StyleUp | Your Beauty World, Connected.",
  description:
    "Explore six Beauty Worlds, discover beauty professionals, and find inspiration for your next appointment.",
  icons: { icon: { url: "/styleup/favicon.svg", type: "image/svg+xml" } },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bodoniModa.variable} ${dmSans.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>{children}</body>
    </html>
  );
}
