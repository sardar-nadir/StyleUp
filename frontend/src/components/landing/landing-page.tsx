"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ActionButton } from "@/components/ui/action";
import { signupHref } from "@/lib/glow-id";

import {
  BRAND_SLOGAN,
  FAQ,
  FOOTER_LINKS,
  LANDING_MEDIA,
  SECTION_LINKS,
  WORLDS,
  type World,
} from "./content";
import { LandingDialog } from "./landing-dialog";
import type { AccountType } from "@/lib/styleup-api";
import { LandingHero } from "./landing-hero";
import {
  BookingSection,
  CirclesSection,
  CreateSection,
  GlowFeedSection,
  GlowIDSection,
} from "./landing-sections";
import { SixWorlds } from "./world-showcase";
import styles from "./landing-page.module.css";

function Header({ open }: { open: (action: "sign-in" | "register") => void }) {
  return (
    <header className={styles.header}>
      <div className={`site-container ${styles.headerInner}`}>
        <a
          href="#top"
          className={styles.headerLogo}
          aria-label="StyleUp, top of page"
        >
          <picture>
            <source
              media="(width < 1024px)"
              srcSet="/styleup/favicon.svg"
              width={150}
              height={200}
            />
            <Image
              src={LANDING_MEDIA.wordmark}
              alt=""
              width={128}
              height={43}
              loading="eager"
            />
          </picture>
        </a>
        <div className={styles.mobileActions}>
          <Link href="/login" className={styles.mobileLogin}>
            Sign in
          </Link>
          <Link href="/signup" className={styles.mobileSignup}>
            Sign up
          </Link>
          <details className={styles.mobileMenu}>
            <summary aria-label="Menu">
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                aria-hidden="true"
              >
                <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" />
              </svg>
            </summary>
            <nav aria-label="Main">
              {SECTION_LINKS.map(({ label, href }) => (
                <a
                  key={href}
                  href={href}
                  onClick={(event) =>
                    event.currentTarget
                      .closest("details")
                      ?.removeAttribute("open")
                  }
                >
                  {label}
                </a>
              ))}
            </nav>
          </details>
        </div>
        <nav className={styles.desktopNav} aria-label="Main">
          {SECTION_LINKS.map(({ label, href }) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
          <button type="button" onClick={() => open("sign-in")}>
            Sign in
          </button>
          <ActionButton
            variant="ink"
            className={styles.navAction}
            onClick={() => open("register")}
          >
            Join StyleUp
          </ActionButton>
        </nav>
      </div>
    </header>
  );
}

function Questions() {
  return (
    <section id="faq" className={styles.faq} aria-labelledby="faq-heading">
      <div className={`site-container ${styles.faqLayout}`}>
        <div id="about" className={styles.faqIntro}>
          <span className={styles.faqDots} aria-hidden="true">
            {WORLDS.map(({ slug }) => (
              <span key={slug} data-world={slug} />
            ))}
          </span>
          <h2 id="faq-heading">Questions, answered.</h2>
          <p>Everything about GlowID, Glow, Circles and booking.</p>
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

/** The closing call, on the same six-colour blend as the hero. */
function Closing({ onJoin }: { onJoin: (role: AccountType) => void }) {
  return (
    <section
      className={`world-blend ${styles.closing}`}
      aria-labelledby="closing-heading"
      data-dark
    >
      <span className={styles.closingDots} aria-hidden="true">
        {WORLDS.map(({ slug }) => (
          <span key={slug} data-world={slug} />
        ))}
      </span>
      <h2 id="closing-heading">Claim your GlowID.</h2>
      <p>One identity across all six Beauty Worlds.</p>
      <div className={styles.closingActions}>
        <button type="button" onClick={() => onJoin("CLIENT")}>
          Join as a client
        </button>
        <button
          type="button"
          data-variant="glass"
          onClick={() => onJoin("PROFESSIONAL")}
        >
          Join as a professional
        </button>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className={styles.footer} data-dark>
      <div className={`site-container ${styles.footerLayout}`}>
        <div className={styles.footerBrand}>
          <Image
            src={LANDING_MEDIA.footerWordmark}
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
            {[
              "Contact",
              "Privacy Policy",
              "Terms of Service",
              "Cookie Policy",
            ].map((label) => (
              <span key={label}>{label}</span>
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

/** The public landing page, with shared registration and World entry points. */
export function LandingPage() {
  const router = useRouter();
  const [world, setWorld] = useState<World | null>(null);
  const [handle, setHandle] = useState("");
  const register = (role: AccountType) =>
    router.push(`/signup?role=${role.toLowerCase()}`);

  function openHeaderAction(next: "sign-in" | "register") {
    router.push(next === "sign-in" ? "/login" : "/signup");
  }

  return (
    <div id="top" className={styles.landing}>
      <a className={styles.skipLink} href="#main-content">
        Skip to content
      </a>
      <Header open={openHeaderAction} />
      <main id="main-content">
        <LandingHero
          handle={handle}
          onHandle={setHandle}
          onRequestGlowId={() => router.push(signupHref(handle))}
        />
        <SixWorlds onWorld={setWorld} />
        <GlowFeedSection />
        <CreateSection />
        <CirclesSection />
        <GlowIDSection
          handle={handle}
          onRegister={() => router.push(signupHref(handle))}
          onProfessional={() => register("PROFESSIONAL")}
        />
        <BookingSection onExploreHair={() => setWorld(WORLDS[0])} />
        <Questions />
        <Closing onJoin={register} />
      </main>
      <Footer />
      {world && <LandingDialog world={world} onClose={() => setWorld(null)} />}
    </div>
  );
}
