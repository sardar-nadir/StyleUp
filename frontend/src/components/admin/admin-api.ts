"use client";

import { useEffect, useState } from "react";

import { RequestError, request, type Account } from "@/lib/styleup-api";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: Account["role"];
  status: "active" | "disabled";
  createdAt: string;
  disabledAt: string | null;
  glowId: string | null;
};

export type UserPage = {
  data: AdminUser[];
  meta: {
    nextCursor: string | null;
    totalCount?: number;
    filteredCount?: number;
  };
};

export const roleLabels = {
  CLIENT: "Client",
  PROFESSIONAL: "Professional",
  ADMIN: "Administrator",
};

export const adminDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "America/New_York",
});

export const userPath = (id: string) =>
  `/api/v1/admin/users/${encodeURIComponent(id)}` as const;

export function accessDestination(error: unknown) {
  if (!(error instanceof RequestError)) return undefined;
  if (error.status === 401) return "/login";
  if (error.code === "EMAIL_NOT_VERIFIED") return "/verify-email";
  if (error.status === 403) return "/";
}

type Result<T> =
  { status: "ready"; data: T } | { status: "error"; error: unknown };

/** Read private records afresh and discard responses from a previous view. */
export function useAdminQuery<T>(path: `/api/${string}`, revision: number) {
  const key = `${path}:${revision}`;
  const [result, setResult] = useState<{ key: string; value: Result<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted)
          setResult({ key, value: { status: "ready", data } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setResult({ key, value: { status: "error", error } });
      },
    );
    return () => controller.abort();
  }, [key, path]);

  return result?.key === key ? result.value : { status: "loading" as const };
}
