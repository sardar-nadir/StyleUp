import { VerifyEmail } from "@/components/auth/auth-forms";

export const metadata = { title: "Verify your email | StyleUp" };

export default function VerifyEmailPage() {
  return <VerifyEmail callback={false} failed={false} />;
}
