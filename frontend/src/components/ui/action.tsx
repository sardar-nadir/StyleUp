import Link from "next/link";
import type { ComponentProps } from "react";

import styles from "./action.module.css";

type Variant = "solid" | "outline" | "ink" | "signature";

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

/** The same action when it only leads somewhere. */
export function ActionLink({
  variant = "solid",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return (
    <Link
      {...props}
      className={`${styles.action} ${styles[variant]} ${className}`}
    />
  );
}
