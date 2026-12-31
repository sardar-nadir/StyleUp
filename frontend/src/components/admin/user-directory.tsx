"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { ActionButton } from "@/components/ui/action";
import { Loading } from "@/components/ui/loading";
import { errorMessage } from "@/lib/styleup-api";

import { AccountStatus } from "./account-status";
import {
  accessDestination,
  adminDate,
  roleLabels,
  useAdminQuery,
  type UserPage,
} from "./admin-api";
import { UserDetails } from "./user-details";
import styles from "./admin.module.css";

const formatCount = new Intl.NumberFormat("en-US");

export function UserDirectory() {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const directory = useRef<HTMLElement>(null);
  const [filters, setFilters] = useState("");
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [feedback, setFeedback] = useState("");
  const [accessLost, setAccessLost] = useState(false);

  const query = new URLSearchParams(filters);
  query.set("limit", "20");
  const cursor = cursors.at(-1);
  if (cursor) query.set("cursor", cursor);
  const result = useAdminQuery<UserPage>(
    `/api/v1/admin/users?${query}`,
    revision,
  );

  function loseAccess(destination: string) {
    setAccessLost(true);
    router.replace(destination);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const search = String(fields.get("q") ?? "").trim();
    const input = form.elements.namedItem("q") as HTMLInputElement;
    input.setCustomValidity(
      search.length === 1 ? "Enter at least two characters." : "",
    );
    if (!input.reportValidity()) return;

    const next = new URLSearchParams();
    if (search) next.set("q", search);
    for (const key of ["role", "status"]) {
      const value = fields.get(key);
      if (typeof value === "string" && value) next.set(key, value);
    }
    showFilters(next.toString());
  }

  function showFilters(next: string) {
    setFilters(next);
    setCursors([undefined]);
    setFeedback("");
    setRevision((current) => current + 1);
  }

  const blocked =
    result.status === "error" ? accessDestination(result.error) : undefined;
  const { totalCount, filteredCount } =
    result.status === "ready" ? result.data.meta : {};

  if (accessLost) return <Loading label="Leaving the admin panel…" />;
  if (blocked)
    return (
      <div className={styles.message}>
        <p role="alert">Your session no longer has access to this page.</p>
        <ActionButton onClick={() => loseAccess(blocked)}>
          Continue
        </ActionButton>
      </div>
    );

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        Users
      </h1>
      <p className={styles.intro}>
        Find StyleUp accounts and manage their access.
      </p>
      <form
        className={styles.filters}
        onSubmit={applyFilters}
        onReset={(event) => {
          const input = event.currentTarget.elements.namedItem(
            "q",
          ) as HTMLInputElement;
          input.setCustomValidity("");
          showFilters("");
        }}
      >
        <div className={styles.filterField}>
          <label htmlFor="admin-search">Name or email</label>
          <input
            id="admin-search"
            name="q"
            type="search"
            maxLength={120}
            placeholder="Search users"
            onChange={(event) => event.currentTarget.setCustomValidity("")}
          />
        </div>
        <div className={styles.filterField}>
          <label htmlFor="admin-role">Account type</label>
          <select id="admin-role" name="role">
            <option value="">All types</option>
            {Object.entries(roleLabels).map(([role, label]) => (
              <option value={role} key={role}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.filterField}>
          <label htmlFor="admin-status">Status</label>
          <select id="admin-status" name="status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>
        <div className={styles.filterActions}>
          <ActionButton type="submit" variant="ink">
            Apply filters
          </ActionButton>
          <ActionButton type="reset" variant="outline">
            Clear filters
          </ActionButton>
        </div>
      </form>

      {feedback && (
        <p className={styles.success} role="status">
          {feedback}
        </p>
      )}

      {totalCount !== undefined && filteredCount !== undefined && (
        <p className={styles.counts} role="status">
          {formatCount.format(totalCount)} total{" "}
          {totalCount === 1 ? "user" : "users"}
          {filters &&
            ` · ${formatCount.format(filteredCount)} matching filters`}
        </p>
      )}

      <section
        ref={directory}
        className={styles.directory}
        aria-label="User directory"
        aria-busy={result.status === "loading"}
        tabIndex={-1}
      >
        {result.status === "loading" ? (
          <Loading label="Loading users…" />
        ) : result.status === "error" ? (
          <div className={styles.message}>
            <p role="alert">
              {errorMessage(result.error, "We couldn’t load users.")}
            </p>
            <ActionButton
              variant="outline"
              onClick={() => setRevision((current) => current + 1)}
            >
              Try again
            </ActionButton>
          </div>
        ) : (
          <>
            {result.data.data.length ? (
              <table className={styles.table} role="table" aria-label="Users">
                <thead role="rowgroup">
                  <tr role="row">
                    <th role="columnheader" scope="col">
                      Account
                    </th>
                    <th role="columnheader" scope="col">
                      Account type
                    </th>
                    <th role="columnheader" scope="col">
                      Status
                    </th>
                    <th role="columnheader" scope="col">
                      Joined
                    </th>
                    <th role="columnheader" scope="col">
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {result.data.data.map((user) => (
                    <tr key={user.id} role="row">
                      <td role="cell" className={styles.identity}>
                        <strong>{user.name}</strong>
                        <span>{user.email}</span>
                      </td>
                      <td role="cell">{roleLabels[user.role]}</td>
                      <td role="cell">
                        <AccountStatus status={user.status} />
                      </td>
                      <td role="cell" className={styles.joined}>
                        <span className={styles.joinedLabel}>Joined </span>
                        <time dateTime={user.createdAt}>
                          {adminDate.format(new Date(user.createdAt))}
                        </time>
                      </td>
                      <td role="cell">
                        <button
                          className={styles.detailsButton}
                          type="button"
                          aria-label={`View details for ${user.name}`}
                          onClick={() => setSelected(user.id)}
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className={styles.message} role="status">
                <h2>No users found</h2>
                <p>Try another search or change the filters.</p>
              </div>
            )}
            {(cursors.length > 1 || result.data.meta.nextCursor) && (
              <nav className={styles.pagination} aria-label="User pages">
                <ActionButton
                  variant="outline"
                  disabled={cursors.length === 1}
                  onClick={() => {
                    directory.current?.focus();
                    setCursors((current) => current.slice(0, -1));
                    setRevision((current) => current + 1);
                  }}
                >
                  Previous
                </ActionButton>
                <span aria-live="polite">Page {cursors.length}</span>
                <ActionButton
                  variant="outline"
                  disabled={!result.data.meta.nextCursor}
                  onClick={() => {
                    const next = result.data.meta.nextCursor;
                    if (!next) return;
                    directory.current?.focus();
                    setCursors((current) => [...current, next]);
                    setRevision((current) => current + 1);
                  }}
                >
                  Next
                </ActionButton>
              </nav>
            )}
          </>
        )}
      </section>

      {selected && (
        <UserDetails
          key={selected}
          userId={selected}
          onClose={() => setSelected(undefined)}
          onAccessLost={loseAccess}
          onAccountUpdated={(name, action) => {
            setFeedback(
              `${name}’s account ${action === "reactivate" ? "was reactivated" : "is disabled"}.`,
            );
            setRevision((current) => current + 1);
            heading.current?.focus();
          }}
        />
      )}
    </>
  );
}
