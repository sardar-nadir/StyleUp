import { redirect } from "next/navigation";

import { LandingPage } from "@/components/landing/landing-page";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { verified, error } = await searchParams;
  if (verified === "1")
    redirect(error ? "/email-verified?error=link" : "/email-verified");
  return <LandingPage />;
}
