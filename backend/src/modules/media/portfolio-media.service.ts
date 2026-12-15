import "server-only";

import { and, eq, sql, type SQLWrapper } from "drizzle-orm";

import { mediaAssets } from "@/infrastructure/db/schema";

const portfolio = {
  purpose: "portfolio",
  status: "verified",
  visibility: "public",
} as const;

export function isPublicPortfolioMedia(
  asset: Pick<
    typeof mediaAssets.$inferSelect,
    "purpose" | "status" | "visibility"
  >,
) {
  return (
    asset.purpose === portfolio.purpose &&
    asset.status === portfolio.status &&
    asset.visibility === portfolio.visibility
  );
}

/** Content reads must use the same asset policy as the signed-download route. */
export function publicPortfolioMediaFilter(ownerId: string | SQLWrapper) {
  return and(
    sql`${mediaAssets.ownerId} = ${ownerId}`,
    eq(mediaAssets.purpose, portfolio.purpose),
    eq(mediaAssets.status, portfolio.status),
    eq(mediaAssets.visibility, portfolio.visibility),
  );
}

export const mediaAccessPath = (id: string) =>
  `/api/v1/media/${encodeURIComponent(id)}`;
