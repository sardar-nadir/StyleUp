import type { CSSProperties } from "react";

import styles from "./step-bar.module.css";

/** Setup progress as separate segments. The step count beside it is the text. */
export function StepBar({
  current,
  total,
}: {
  current: number;
  total: number;
}) {
  return (
    <div className={styles.bar} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          data-done={i < current || undefined}
          style={{ "--at": `${(i / (total - 1)) * 100}%` } as CSSProperties}
        />
      ))}
    </div>
  );
}
