import type { ReactNode } from "react";

import { MembersOnly } from "@/components/auth/members-only";

/** Members only: guests sign in first and come back here. */
export default function Layout({ children }: { children: ReactNode }) {
  return <MembersOnly>{children}</MembersOnly>;
}
