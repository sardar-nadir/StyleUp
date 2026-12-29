export const siteOrigin = new URL(
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://styleup-inky.vercel.app",
).origin;
