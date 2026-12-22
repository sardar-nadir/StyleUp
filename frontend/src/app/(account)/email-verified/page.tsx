import { VerifyEmail } from "@/components/auth/auth-forms";

export const metadata = {
  title: "Verify your email | StyleUp",
  robots: { index: false, follow: false },
};

export default async function VerifyCallback({
  searchParams,
}: PageProps<"/email-verified">) {
  const { error } = await searchParams;
  return <VerifyEmail callback failed={Boolean(error)} />;
}
