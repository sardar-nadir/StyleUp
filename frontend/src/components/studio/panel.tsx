"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";

import { PanelContext } from "./studio-shell";
import styles from "./studio.module.css";

/**
 * An editor over the GlowID page: a sheet on phones, a dialog on wider
 * screens. Unsaved changes are asked about before it closes. `narrow` fits it
 * to a single column, such as the share card.
 */
export function Panel({
  label,
  narrow,
  onClose,
  children,
}: {
  label: string;
  narrow?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const closing = useRef(onClose);
  useEffect(() => {
    closing.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  const panel = useMemo(
    () => ({
      close: (saved = false) => {
        if (
          !saved &&
          dirty.current &&
          !window.confirm("Leave without saving your changes?")
        )
          return;
        closing.current();
      },
      setDirty: (value: boolean) => {
        dirty.current = value;
      },
    }),
    [],
  );

  return (
    <dialog
      ref={ref}
      className={styles.panel}
      data-narrow={narrow || undefined}
      aria-label={label}
      onCancel={(event) => {
        // File pickers inside the panel also send a cancel event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        panel.close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) panel.close();
      }}
    >
      <PanelContext value={panel}>{children}</PanelContext>
    </dialog>
  );
}
