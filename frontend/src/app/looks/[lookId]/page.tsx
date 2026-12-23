import { LookDetail } from "@/components/glowfeed/look-detail";

export const metadata = { title: "Look | GlowFeed" };

export default async function LookPage(props: PageProps<"/looks/[lookId]">) {
  return <LookDetail publicId={(await props.params).lookId} />;
}
