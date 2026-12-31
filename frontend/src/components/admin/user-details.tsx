"use client";

import { useEffect, useRef, useState } from "react";

import { Feedback, useSubmit } from "@/components/auth/auth-controls";
import { ActionButton } from "@/components/ui/action";
import { Loading } from "@/components/ui/loading";
import { errorMessage, write } from "@/lib/styleup-api";

import { AccountStatus } from "./account-status";
import {
  accessDestination,
  adminDate,
  roleLabels,
  useAdminQuery,
  userPath,
  type AdminUser,
} from "./admin-api";
import styles from "./admin.module.css";

export function UserDetails({
  userId,
  onClose,
  onAccountUpdated,
  onAccessLost,
}: {
  userId: string;
  onClose: () => void;
  onAccountUpdated: (name: string, action: "disable" | "reactivate") => void;
  onAccessLost: (destination: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const accountAction = useRef<HTMLButtonElement>(null);
  const [revision, setRevision] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const task = useSubmit();
  const path = userPath(userId);
  const result = useAdminQuery<{ data: AdminUser }>(path, revision);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (confirming) keep.current?.focus();
  }, [confirming]);

  const user = result.status === "ready" ? result.data.data : undefined;
  const reactivating = user?.status === "disabled";
  const action = reactivating ? "reactivate" : "disable";
  const actionLabel = reactivating ? "Reactivate account" : "Disable account";
  const blocked =
    result.status === "error" ? accessDestination(result.error) : undefined;

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="admin-account-title"
      onClose={onClose}
      onCancel={(event) => {
        if (task.pending) event.preventDefault();
      }}
    >
      <div className={styles.dialogHeader}>
        <h2 id="admin-account-title">
          {confirming ? `${actionLabel}?` : "Account details"}
        </h2>
        <button
          className={styles.detailsButton}
          type="button"
          disabled={task.pending}
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
      </div>

      {result.status === "loading" && (
        <Loading label="Loading account details…" />
      )}
      {result.status === "error" && (
        <div className={styles.message}>
          <p role="alert">
            {blocked
              ? "Your session no longer has access to this account."
              : errorMessage(result.error, "We couldn’t load this account.")}
          </p>
          <ActionButton
            variant="outline"
            onClick={() =>
              blocked
                ? onAccessLost(blocked)
                : setRevision((current) => current + 1)
            }
          >
            {blocked ? "Continue" : "Try again"}
          </ActionButton>
        </div>
      )}

      {user &&
        (confirming ? (
          <form
            className={styles.confirm}
            onSubmit={(event) =>
              task.submit(
                event,
                async (fields) => {
                  const reason = String(fields.get("reason") ?? "").trim();
                  try {
                    await write(`${path}/${action}`, reason ? { reason } : {});
                  } catch (error) {
                    const destination = accessDestination(error);
                    if (!destination) throw error;
                    onAccessLost(destination);
                    return;
                  }
                  dialog.current?.close();
                  onAccountUpdated(user.name, action);
                },
                `We couldn’t ${action} this account. Try again.`,
              )
            }
          >
            <p>
              <strong>{user.name}</strong>{" "}
              {reactivating
                ? "will be able to sign in again."
                : "will be signed out of all devices and blocked from signing in."}
            </p>
            {!reactivating && (
              <div className={styles.reasonField}>
                <label htmlFor="admin-disable-reason">Reason (optional)</label>
                <textarea
                  id="admin-disable-reason"
                  name="reason"
                  rows={3}
                  maxLength={500}
                  readOnly={task.pending}
                  aria-describedby="admin-reason-note"
                />
                <span id="admin-reason-note" className={styles.reasonNote}>
                  The audit log records whether you provided a reason.
                </span>
              </div>
            )}
            <Feedback error={task.error} />
            <div className={styles.dialogActions}>
              <ActionButton
                ref={keep}
                variant="outline"
                disabled={task.pending}
                onClick={() => {
                  task.setError("");
                  setConfirming(false);
                  requestAnimationFrame(() => accountAction.current?.focus());
                }}
              >
                {reactivating ? "Keep account disabled" : "Keep account active"}
              </ActionButton>
              <ActionButton
                type="submit"
                className={reactivating ? undefined : styles.danger}
                disabled={task.pending}
              >
                {task.pending
                  ? reactivating
                    ? "Reactivating…"
                    : "Disabling…"
                  : actionLabel}
              </ActionButton>
            </div>
          </form>
        ) : (
          <>
            <div className={styles.detailTitle}>
              <div>
                <h3>{user.name}</h3>
                <p>{user.email}</p>
              </div>
              <AccountStatus status={user.status} />
            </div>
            <dl className={styles.details}>
              <div>
                <dt>Account type</dt>
                <dd>{roleLabels[user.role]}</dd>
              </div>
              <div>
                <dt>GlowID</dt>
                <dd>{user.glowId ? `@${user.glowId}` : "None"}</dd>
              </div>
              <div>
                <dt>Email verification</dt>
                <dd>{user.emailVerified ? "Verified" : "Unverified"}</dd>
              </div>
              <div>
                <dt>Joined</dt>
                <dd>
                  <time dateTime={user.createdAt}>
                    {adminDate.format(new Date(user.createdAt))}
                  </time>
                </dd>
              </div>
              {user.disabledAt && (
                <div>
                  <dt>Disabled on</dt>
                  <dd>
                    <time dateTime={user.disabledAt}>
                      {adminDate.format(new Date(user.disabledAt))}
                    </time>
                  </dd>
                </div>
              )}
              <div className={styles.userId}>
                <dt>User ID</dt>
                <dd>{user.id}</dd>
              </div>
            </dl>
            <div className={styles.detailFooter}>
              {user.role === "ADMIN" ? (
                <p>Administrator accounts are protected from disabling.</p>
              ) : (
                <ActionButton
                  ref={accountAction}
                  variant="outline"
                  className={reactivating ? undefined : styles.dangerOutline}
                  onClick={() => setConfirming(true)}
                >
                  {actionLabel}
                </ActionButton>
              )}
            </div>
          </>
        ))}
    </dialog>
  );
}
