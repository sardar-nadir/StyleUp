import { ResetPassword } from "@/components/auth/auth-forms";

export const metadata = {
  title: "Reset password | StyleUp",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  const { token, error } = await searchParams;
  return (
    <ResetPassword
      token={
        !error && typeof token === "string" && token.length <= 512
          ? token
          : undefined
      }
    />
  );
}
