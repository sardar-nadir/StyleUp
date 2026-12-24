import { Credentials } from "@/components/auth/auth-forms";

export const metadata = { title: "Sign in | StyleUp" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { role, reset, continue: next } = await searchParams;
  return (
    <Credentials
      mode="login"
      role={role === "professional" ? "PROFESSIONAL" : "CLIENT"}
      reset={reset === "1"}
      continueTo={
        next === "onboarding" || next === "account" || next === "bookings"
          ? next
          : undefined
      }
    />
  );
}
