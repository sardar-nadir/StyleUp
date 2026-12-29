"use client";

import { useState, type ReactNode } from "react";

import styles from "./glowfeed.module.css";

/** Shares a link (the current page by default) with the system sheet, or copies it. */
export function ShareButton({
  title,
  url: link,
  label,
  className,
}: {
  title: string;
  url?: string;
  label: ReactNode;
  className: string;
}) {
  const [status, setStatus] = useState("");

  async function share() {
    // The page alone, never a booking someone has started on it.
    const url = link ?? `${location.origin}${location.pathname}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus("Copy the link from your browser’s address bar.");
    }
  }

  return (
    <div className={styles.share}>
      <button type="button" className={className} onClick={share}>
        {label}
      </button>
      <p role="status" className={styles.shareStatus}>
        {status}
      </p>
    </div>
  );
}
