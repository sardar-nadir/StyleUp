"use client";

import { useEffect, useRef, useState } from "react";

import { ActionButton } from "@/components/ui/action";
import { normalizeGlowId } from "@/lib/glow-id";

import { LANDING_MEDIA } from "./content";
import handleStyles from "./landing-page.module.css";
import styles from "./landing-previews.module.css";
import { Portrait } from "./portrait";

/** Entering a handle here leaves the claim for registration. */
export function HandleField({
  id,
  handle,
  onHandle,
  compact = false,
}: {
  id: string;
  handle: string;
  onHandle: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <label className={handleStyles.handleField} htmlFor={id}>
      <span className={compact ? handleStyles.handleLabelHidden : undefined}>
        Preferred handle
      </span>
      <span className={handleStyles.handleInput}>
        <span aria-hidden="true">@</span>
        <input
          id={id}
          value={handle}
          onChange={(event) => onHandle(normalizeGlowId(event.target.value))}
          placeholder="yourhandle"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={80}
        />
      </span>
    </label>
  );
}

const DISCOVERY_STEPS = [
  [
    "Discover",
    "Explore relevant Looks and find beauty professionals across your interests.",
  ],
  [
    "Connect",
    "Get to know the professional, their work and the services they offer.",
  ],
  [
    "Book",
    "Request an appointment directly from a Look or service when booking is available.",
  ],
  [
    "Return",
    "Save your inspiration, revisit trusted professionals and continue your beauty journey.",
  ],
] as const;

const PROFILE_FEATURES = [
  {
    title: "My Worlds",
    description: "What you love",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3a13 13 0 0 0 0 18m0-18a13 13 0 0 1 0 18",
  },
  {
    title: "Portfolio",
    description: "Work and Looks",
    icon: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  },
  {
    title: "My Looks",
    description: "Kept for next time",
    icon: "M6 4h12v16l-6-4-6 4z",
  },
  {
    title: "My Beauty Circle",
    description: "Trusted people",
    icon: "M8 8h8a4 4 0 0 1 0 8H8a4 4 0 0 1 0-8Zm4 0a4 4 0 0 1 0 8",
  },
  {
    title: "Share and QR",
    description: "One link, one code",
    icon: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m4-7h8v8H8z",
  },
  {
    title: "My Beauty Journey",
    description: "Private by default",
    icon: "M8 10V7a4 4 0 0 1 8 0v3m-10 0h12v10H6z",
  },
] as const;

const BOOKING_STEPS = [
  {
    number: 1,
    title: "Request",
    description: "Choose a service and an open time.",
  },
  {
    number: 2,
    title: "Confirmed",
    description:
      "The professional accepts. Reschedule or cancel if plans change.",
  },
  {
    number: 3,
    title: "Completed",
    description: "The visit joins your private history.",
  },
  {
    number: 4,
    title: "Verified feedback",
    description: "Only completed visits can be reviewed.",
  },
  {
    number: 5,
    title: "Rebook",
    description: "Same service, same person, a few taps.",
  },
] as const;

const PREVIEW_TIMES = ["10 AM", "11 AM", "2 PM"];

export function GlowFeed({
  onBooking,
  onWaitlist,
}: {
  onBooking: () => void;
  onWaitlist: () => void;
}) {
  return (
    <section
      id="how-it-works"
      className={styles.glowFeed}
      aria-labelledby="glowfeed-heading"
    >
      <div className={styles.sectionLayout}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>GlowFeed</p>
          <h2 id="glowfeed-heading">Inspiration you can act on.</h2>
          <p>
            Discover Looks, explore the talent behind them and find the services
            that bring your inspiration to life.
          </p>
        </div>
        <div>
          <ol className={styles.discoverySteps}>
            {DISCOVERY_STEPS.map(([title, description], index) => (
              <li key={title}>
                <h3>
                  <span className={styles.stepIndex}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {title}
                </h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <div
            className={styles.lookChoices}
            role="group"
            aria-label="Explore example Looks"
          >
            <ActionButton onClick={onBooking}>A Look you can book</ActionButton>
            <ActionButton onClick={onWaitlist}>
              A Look with a waitlist
            </ActionButton>
          </div>
        </div>
      </div>
    </section>
  );
}

export function GlowID({
  handle,
  onRegister,
  onProfessional,
}: {
  handle: string;
  onRegister: () => void;
  onProfessional: () => void;
}) {
  return (
    <section
      id="glow-id-profile"
      className={styles.glowID}
      data-dark
      aria-labelledby="glow-profile-heading"
    >
      <div className={styles.sectionLayout}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>GlowID</p>
          <h2 id="glow-profile-heading">
            Your beauty identity. Everywhere you go.
          </h2>
          <p>
            One identity for the Worlds you love, the Looks that inspire you and
            the beauty relationships you build.
          </p>
        </div>
        <div className={styles.profile}>
          <div className={styles.profilePhoto}>
            <Portrait src={LANDING_MEDIA.glowAvatar} sizes="96px" />
          </div>
          <h3>Amara Reyes</h3>
          <p>@{handle || "amara"} · example</p>
          <span className={styles.profileGlow}>
            <span aria-hidden="true">✦</span> Glow from Noor Vale
          </span>
          <ul className={styles.profileFeatures}>
            {PROFILE_FEATURES.map(({ title, description, icon }) => (
              <li key={title}>
                <span className={styles.profileIcon} aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={icon} />
                  </svg>
                </span>
                <div>
                  <h4>{title}</h4>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.profileActions}>
          <button
            id="professionals"
            className={styles.professionalLink}
            type="button"
            onClick={onProfessional}
          >
            For professionals: Portfolio, Services, Availability and Share
            GlowID.
          </button>
          <ActionButton
            id="request-glowid"
            className={styles.lightAction}
            onClick={onRegister}
          >
            Request Your GlowID <span aria-hidden="true">→</span>
          </ActionButton>
        </div>
      </div>
    </section>
  );
}

function BookingExample({ onExploreHair }: { onExploreHair: () => void }) {
  const [time, setTime] = useState("11 AM");
  const [showRequest, setShowRequest] = useState(false);

  return (
    <div className={styles.bookingExample}>
      <strong>Cut &amp; styling</strong>
      <p>Example service · $85 · 60 min</p>
      <fieldset className={styles.times}>
        <legend>Example availability</legend>
        {PREVIEW_TIMES.map((option) => (
          <label key={option}>
            <input
              type="radio"
              name="example-time"
              value={option}
              checked={time === option}
              onChange={() => {
                setTime(option);
                setShowRequest(false);
              }}
            />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>
      <ActionButton
        onClick={() => setShowRequest((current) => !current)}
        aria-expanded={showRequest}
      >
        Preview appointment request
      </ActionButton>
      <p className={styles.previewNote} role="status">
        {showRequest
          ? `${time} · Example request awaiting confirmation. Requests go to the professional for review.`
          : "Sample prices and times are illustrative."}
      </p>
      <button type="button" className={styles.hairLink} onClick={onExploreHair}>
        Explore Hair World
      </button>
    </div>
  );
}

export function Booking({
  open,
  onOpen,
  onExploreHair,
}: {
  open: boolean;
  onOpen: (open: boolean) => void;
  onExploreHair: () => void;
}) {
  const steps = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const timeline = steps.current;
    if (!timeline) return;

    const items = timeline.querySelectorAll("li");
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    let frame = 0;

    const update = () => {
      frame = 0;
      if (!motion.matches) return;

      const playhead = window.innerHeight * 0.68;
      const bounds = Array.from(items, (item) => item.getBoundingClientRect());
      items.forEach((item, index) => {
        const { top, bottom } = bounds[index];
        const next = bounds[index + 1]?.top ?? bottom;
        const progress = clamp((playhead - top) / Math.max(next - top, 1));
        const marker = clamp((playhead - top + 24) / 40);
        item.style.setProperty("--booking-progress", String(progress));
        item.style.setProperty("--booking-marker", String(marker));
      });
      timeline.setAttribute("data-scroll-timeline", "");
    };

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    const observer = new ResizeObserver(schedule);
    observer.observe(timeline.closest("section") ?? timeline);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    schedule();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section
      id="booking"
      className={styles.booking}
      data-dark
      aria-labelledby="booking-heading"
    >
      <div className={styles.sectionLayout}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>Booking</p>
          <h2 id="booking-heading">Turn inspiration into an appointment.</h2>
          <p>
            Find the right service, request an available appointment and manage
            your beauty visits. Professionals can manage their schedule,
            services, availability and requests in the same role-aware
            experience.
          </p>
          <details
            id="booking-preview"
            className={styles.bookingDetails}
            open={open}
            onToggle={(event) => onOpen(event.currentTarget.open)}
          >
            <summary
              id="booking-preview-trigger"
              className={styles.lightAction}
            >
              See How Booking Works <span aria-hidden="true">→</span>
            </summary>
            <BookingExample onExploreHair={onExploreHair} />
          </details>
        </div>
        <div>
          <ol ref={steps} className={styles.bookingSteps}>
            {BOOKING_STEPS.map(({ number, title, description }) => (
              <li key={number} value={number}>
                <span className={styles.stepNumber} aria-hidden="true">
                  {number}
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className={styles.bookingNote}>
            Request-based booking first. Instant booking is planned for
            professionals who choose it.
          </p>
        </div>
      </div>
    </section>
  );
}
