import { notFound } from "next/navigation";

import { findHairPick, HAIR_PICKS } from "@/components/glowfeed/hair-picks";
import { PickDetail } from "@/components/glowfeed/look-detail";

export const dynamicParams = false;

export function generateStaticParams() {
  return HAIR_PICKS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata(
  props: PageProps<"/glowfeed/picks/[slug]">,
) {
  const pick = findHairPick((await props.params).slug);
  return pick
    ? { title: `${pick.title} | GlowFeed`, description: pick.description }
    : {};
}

export default async function HairPickPage(
  props: PageProps<"/glowfeed/picks/[slug]">,
) {
  const pick = findHairPick((await props.params).slug);
  if (!pick) notFound();
  return <PickDetail pick={pick} />;
}
