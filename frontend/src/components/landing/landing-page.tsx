"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useGlowId } from "@/components/auth/use-glow-id";
import { normalizeGlowId, signupHref } from "@/lib/glow-id";

import {
  BRAND_SLOGAN,
  FAQ,
  FOOTER_LINKS,
  LANDING_MEDIA,
  WORLDS,
  type World,
} from "./content";
import { LandingAudiences } from "./landing-audiences";
import { LandingDialog } from "./landing-dialog";
import type { AccountType } from "@/lib/styleup-api";
import { LandingHeader } from "./landing-header";
import { LandingHero } from "./landing-hero";
import {
  BookingSection,
  CirclesSection,
  CreateSection,
  GlowFeedSection,
  GlowIDSection,
  JourneySection,
} from "./landing-sections";
import { useSignedIn } from "./use-signed-in";
import { SixWorlds } from "./world-showcase";
import styles from "./landing-page.module.css";

function Questions() {
  return (
    <section id="faq" className={styles.faq} aria-labelledby="faq-heading">
      <div className={`site-container ${styles.faqLayout}`}>
        <div className={styles.faqIntro}>
          <span className={styles.faqDots} aria-hidden="true">
            {WORLDS.map(({ slug }) => (
              <span key={slug} data-world={slug} />
            ))}
          </span>
          <h2 id="faq-heading">Questions, answered.</h2>
          <p>GlowID, privacy, booking and what comes later.</p>
        </div>
        <div className={styles.faqItems}>
          {FAQ.map(({ question, answer }, index) => (
            <details
              name="styleup-faq"
              key={question}
              data-world={WORLDS[index % WORLDS.length].slug}
            >
              <summary>
                {question}
                <span aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The founding community: one registration for clients and professionals. */
export function Closing({ onJoin }: { onJoin: (role: AccountType) => void }) {
  const { signedIn, path } = useSignedIn();
  return (
    <section
      id="join"
      className={`world-blend ${styles.closing}`}
      aria-labelledby="closing-heading"
      data-dark
    >
      <span className={styles.closingDots} aria-hidden="true">
        {WORLDS.map(({ slug }) => (
          <span key={slug} data-world={slug} />
        ))}
      </span>
      <h2 id="closing-heading">Help shape what opens next.</h2>
      <p>
        {signedIn
          ? "Choose the Beauty Worlds you want on your GlowID. That helps us decide where to go after Hair."
          : "Create your account, then tell us your city and the Beauty Worlds you want. That helps us decide where to go after Hair."}
      </p>
      {signedIn ? (
        <div className={styles.closingActions}>
          <Link href="/glowfeed">Open GlowFeed</Link>
          <Link href={path} data-variant="glass">
            Your GlowID
          </Link>
        </div>
      ) : (
        <>
          <div className={styles.closingActions}>
            <button type="button" onClick={() => onJoin("CLIENT")}>
              Request Your GlowID
            </button>
            <button
              type="button"
              data-variant="glass"
              onClick={() => onJoin("PROFESSIONAL")}
            >
              Join as a Professional
            </button>
          </div>
          <p className={styles.closingNote}>
            Professionals can join without giving up the tools they already use.
          </p>
        </>
      )}
    </section>
  );
}

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`site-container ${styles.footerLayout}`}>
        <div className={styles.footerBrand}>
          <Image
            src={LANDING_MEDIA.wordmark}
            alt="StyleUp"
            width={350}
            height={117}
            loading="eager"
          />
          <p>{BRAND_SLOGAN}</p>
        </div>
        <div className={styles.footerLinks}>
          <nav aria-label="Footer">
            {FOOTER_LINKS.map(({ label, href }) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
        </div>
        <div className={styles.footerBase}>
          <small>© 2026 StyleUp</small>
          <a href="#top">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}

const refused = (status: string) => status === "taken" || status === "invalid";

/** The public landing page, with shared registration and World entry points. */
export function LandingPage() {
  const router = useRouter();
  const [world, setWorld] = useState<World | null>(null);
  const glowId = useGlowId();
  /** Goes to sign-up, leaving behind a handle that is known not to work. */
  const register = (role?: AccountType) =>
    router.push(signupHref(refused(glowId.status) ? "" : glowId.handle, role));
  /** The GlowID forms go on only with a free handle, or none. If the check
      itself fails, sign-up makes it again. */
  async function requestGlowId(form: HTMLFormElement, role?: AccountType) {
    const status = await glowId.settle();
    const input = form.querySelector("input");
    // They may have left or typed on while a slow check was running.
    if (
      !form.isConnected ||
      normalizeGlowId(input?.value ?? "") !== glowId.handle
    )
      return;
    if (refused(status)) {
      glowId.reveal();
      input?.focus();
    } else router.push(signupHref(glowId.handle, role));
  }

  return (
    <div id="top" className={styles.landing}>
      <a className={styles.skipLink} href="#main-content">
        Skip to content
      </a>
      <LandingHeader />
      <main id="main-content">
        <LandingHero
          glowId={glowId}
          onRequestGlowId={requestGlowId}
          onProfessional={() => register("PROFESSIONAL")}
        />
        <SixWorlds onWorld={setWorld} />
        <GlowFeedSection />
        <BookingSection />
        <JourneySection />
        <LandingAudiences onJoin={register} />
        <CreateSection />
        <GlowIDSection glowId={glowId} onRequestGlowId={requestGlowId} />
        <CirclesSection />
        <Questions />
        <Closing onJoin={register} />
      </main>
      <Footer />
      {world && <LandingDialog world={world} onClose={() => setWorld(null)} />}
    </div>
  );
}
