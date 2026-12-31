"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import {
  dayKey,
  formatDay,
  type LocalDay,
} from "@/components/booking/booking-time";

import styles from "./glowfeed.module.css";

const dateLabel = (day: LocalDay) =>
  formatDay(day, { weekday: "short", month: "short", day: "numeric" });

export function BookingDatePicker({
  title,
  days,
  day,
  onChange,
}: {
  title: string;
  days: LocalDay[];
  day: LocalDay;
  onChange: (date: string) => void;
}) {
  const picker = useRef<HTMLDetailsElement>(null);
  const field = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const selected = dayKey(day);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      const details = picker.current;
      if (
        details &&
        event.target instanceof Node &&
        !details.contains(event.target)
      )
        details.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function handleKeys(event: KeyboardEvent<HTMLDetailsElement>) {
    const details = event.currentTarget;
    if (event.key === "Escape" && details.open) {
      event.preventDefault();
      details.open = false;
      field.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    details.open = true;
    const options = Array.from(details.querySelectorAll("button"));
    const focused = options.findIndex(
      (option) => option === document.activeElement,
    );
    const last = options.length - 1;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? last
          : event.key === "ArrowDown"
            ? Math.min(focused + 1, last)
            : focused < 0
              ? last
              : Math.max(focused - 1, 0);
    options[next]?.focus();
  }

  return (
    <details
      ref={picker}
      className={styles.cardDate}
      onKeyDown={handleKeys}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          event.currentTarget.open = false;
      }}
    >
      <summary
        ref={field}
        aria-label={`Booking date for ${title}, ${dateLabel(day)}`}
        className={styles.cardDateField}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3.5" y="5.5" width="17" height="15" rx="2" />
          <path d="M7.5 3.5v4m9-4v4m-13 2h17" />
        </svg>
        <span>{dateLabel(day)}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </summary>
      <ul className={styles.cardDateOptions} aria-label="Booking dates">
        {days.map((option) => {
          const date = dayKey(option);
          return (
            <li key={date}>
              <button
                type="button"
                aria-pressed={date === selected}
                onClick={() => {
                  if (date !== selected) onChange(date);
                  if (picker.current) picker.current.open = false;
                  field.current?.focus();
                }}
              >
                {dateLabel(option)}
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
