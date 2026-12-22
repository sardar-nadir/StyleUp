import type { Metadata } from "next";
import localFont from "next/font/local";

import "./globals.css";

const imbue = localFont({
  src: "./fonts/imbue.woff2",
  variable: "--font-imbue",
  weight: "500",
  display: "swap",
});

const schibsted = localFont({
  src: "./fonts/schibsted-grotesk.woff2",
  variable: "--font-schibsted",
  weight: "400 700",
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
      className={`${imbue.variable} ${schibsted.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>{children}</body>
    </html>
  );
}
