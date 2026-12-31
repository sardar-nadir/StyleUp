import type { AdminUser } from "./admin-api";
import styles from "./admin.module.css";

export function AccountStatus({ status }: { status: AdminUser["status"] }) {
  return (
    <span className={styles.status} data-status={status}>
      {status === "active" ? "Active" : "Disabled"}
    </span>
  );
}
