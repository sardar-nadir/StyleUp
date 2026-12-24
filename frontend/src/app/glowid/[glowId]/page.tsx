import { notFound } from "next/navigation";

import { IDENTIFIER } from "@/components/booking/booking-api";
import { GlowIdPage } from "@/components/glowid/public-glowid";

export const metadata = { title: "GlowID | StyleUp" };

/** The canonical share link a GlowID's QR code and share URL point to. */
export default async function Page(props: PageProps<"/glowid/[glowId]">) {
  const { glowId } = await props.params;
  if (!IDENTIFIER.test(glowId)) notFound();
  return <GlowIdPage glowId={glowId} />;
}
