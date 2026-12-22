import { normalizeGlowId } from "@/lib/glow-id";
import { Credentials } from "@/components/auth/auth-forms";

export const metadata = { title: "Join StyleUp" };

export default async function Signup({ searchParams }: PageProps<"/signup">) {
  const { role, glowId } = await searchParams;
  const handle =
    typeof glowId === "string" ? normalizeGlowId(glowId.slice(0, 80)) : "";
  return (
    <Credentials
      key={`${typeof role === "string" ? role : ""}:${handle}`}
      mode="signup"
      initialGlowId={handle}
      role={
        role === "client"
          ? "CLIENT"
          : role === "professional"
            ? "PROFESSIONAL"
            : undefined
      }
    />
  );
}
