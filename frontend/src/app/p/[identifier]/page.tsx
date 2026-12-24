import { ProfessionalProfile } from "@/components/booking/professional-profile";

export const metadata = { title: "Professional | StyleUp" };

export default async function ProfessionalPage(
  props: PageProps<"/p/[identifier]">,
) {
  const { identifier } = await props.params;
  return <ProfessionalProfile identifier={identifier} />;
}
