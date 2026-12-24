"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./studio.module.css";

const TABS = [
  { href: "/glowfeed", label: "GlowFeed", icon: "feed" },
  { href: null, label: "Explore", icon: "explore" },
  { href: "/studio/looks/new", label: "Create", icon: "create" },
  { href: "/studio/appointments", label: "Booking", icon: "booking" },
  { href: "/glowid", label: "GlowID", icon: "glowid" },
] as const;

function TabIcon({ name }: { name: (typeof TABS)[number]["icon"] }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "feed")
    return (
      <svg {...common}>
        <rect x="5" y="9" width="14" height="11" rx="2" />
        <path d="M7 6h10M9 3h6" />
      </svg>
    );
  if (name === "explore")
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4 4" />
      </svg>
    );
  if (name === "create")
    return (
      <svg {...common} strokeWidth={2}>
        <path d="M12 5v14M5 12h14" />
      </svg>
    );
  if (name === "booking")
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="3" />
        <path d="M8 3v4M16 3v4M8.5 13l2.5 2.5 4.5-5" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c1.2-3.6 3.9-5.5 7-5.5s5.8 1.9 7 5.5" />
    </svg>
  );
}

/**
 * A professional's bottom tabs on phones. Create adds a Look; Booking opens
 * their appointments. Explore is disabled until that screen exists.
 */
export function ProTabs() {
  const path = usePathname();
  return (
    <>
      <div className={styles.tabsSpacer} aria-hidden="true" />
      <nav className={styles.tabs} aria-label="StyleUp">
        {TABS.map((tab) => {
          // Not built yet: shown so the tabs keep their place, but not a link.
          if (!tab.href)
            return (
              <span
                key={tab.label}
                className={styles.tab}
                role="link"
                aria-disabled="true"
                aria-label={`${tab.label}, coming later`}
              >
                <span className={styles.tabIcon}>
                  <TabIcon name={tab.icon} />
                </span>
                {tab.label}
              </span>
            );
          const current =
            tab.href === "/glowid"
              ? path.startsWith("/glowid") ||
                (path.startsWith("/studio/") &&
                  !path.startsWith("/studio/looks/new") &&
                  !path.startsWith("/studio/appointments"))
              : path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={styles.tab}
              data-create={tab.icon === "create" || undefined}
              aria-current={current ? "page" : undefined}
            >
              <span className={styles.tabIcon}>
                <TabIcon name={tab.icon} />
              </span>
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
