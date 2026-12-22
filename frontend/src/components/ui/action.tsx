import type { ComponentProps } from "react";

import styles from "./action.module.css";

type Variant = "solid" | "outline" | "ink";

/** The landing page's shared primary and secondary actions. */
export function ActionButton({
  variant = "solid",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      {...props}
      type={type}
      className={`${styles.action} ${styles[variant]} ${className}`}
    />
  );
}
