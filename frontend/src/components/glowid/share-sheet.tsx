"use client";

import { useEffect, useRef, useState } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import { QrCode } from "@/components/studio/qr-code";
import studio from "@/components/studio/studio.module.css";

import { shortUrl, updateClient, type ClientProfile } from "./client-api";
import styles from "./glowid.module.css";

/** Share GlowID: a private profile is made public first, only when asked. */
export function ShareSheet({
  profile,
  onProfile,
  open,
  onClose,
}: {
  profile: ClientProfile;
  onProfile: (profile: ClientProfile) => void;
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const task = useSubmit(true);
  const [copied, setCopied] = useState("");
  const url = profile.shareUrl;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close() {
    setCopied("");
    onClose();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link copied.");
    } catch {
      setCopied("We couldn’t copy it. Select the link above instead.");
    }
  }

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby="share-title"
      onClose={close}
      onClick={(event) => {
        // The dialog itself is only hit outside its content: the backdrop.
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className={styles.sheetBody}>
        <div className={styles.sheetTop}>
          <h2 id="share-title">Share GlowID</h2>
          <button
            type="button"
            className={styles.close}
            aria-label="Close"
            onClick={close}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {profile.isPublic ? (
          <>
            <p>Shares your public profile only.</p>
            <div className={styles.qrLarge}>
              <QrCode value={url} label={`QR code for ${shortUrl(url)}`} />
            </div>
            <p className={styles.link}>{shortUrl(url)}</p>
            <button
              type="button"
              className={studio.primary}
              onClick={() => void copy()}
            >
              Copy link
            </button>
            {canShare && (
              <button
                type="button"
                className={studio.outline}
                onClick={() =>
                  void navigator
                    .share({ title: profile.displayName, url })
                    .catch(() => undefined)
                }
              >
                Send link
              </button>
            )}
          </>
        ) : (
          <>
            <p>
              Your profile is private, so your link and QR code don’t open yet.
              Making it public shows your name, GlowID, bio and area. Your
              photo, email and visits stay private.
            </p>
            <button
              type="button"
              className={studio.primary}
              disabled={task.pending}
              onClick={() =>
                void task.run(async () => {
                  onProfile(await updateClient({ isPublic: true }));
                }, "We couldn’t make your profile public. Try again.")
              }
            >
              {task.pending ? "Saving…" : "Make my profile public"}
            </button>
          </>
        )}
        {task.error && (
          <p className={studio.fieldError} role="alert">
            {task.error}
          </p>
        )}
        <p className={studio.status} role="status">
          {copied}
        </p>
      </div>
    </dialog>
  );
}
