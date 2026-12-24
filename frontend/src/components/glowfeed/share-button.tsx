"use client";

import { useState } from "react";

import styles from "./glowfeed.module.css";

/** Shares the current page with the system sheet, or copies its link. */
export function ShareButton({
  title,
  label = "Share this Look",
  className = styles.primary,
}: {
  title: string;
  label?: string;
  className?: string;
}) {
  const [status, setStatus] = useState("");

  async function share() {
    const url = window.location.href;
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
