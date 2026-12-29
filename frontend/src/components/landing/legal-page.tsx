import type { ReactNode } from "react";

import { WORLDS } from "./content";
import { LandingHeader } from "./landing-header";
import { Footer } from "./landing-page";
import aboutStyles from "./about-page.module.css";
import contactStyles from "./contact-page.module.css";
import pageStyles from "./landing-page.module.css";
import styles from "./legal-page.module.css";

type LegalSection = { id: string; title: string; body: ReactNode };

function SectionLinks({ sections }: { sections: readonly LegalSection[] }) {
  return (
    <ol className={styles.sectionLinks}>
      {sections.map(({ id, title }) => (
        <li key={id}>
          <a href={`#${id}`}>{title}</a>
        </li>
      ))}
    </ol>
  );
}

export function LegalPage({
  title,
  tagline,
  effectiveDate,
  introduction,
  sections,
}: {
  title: string;
  tagline: string;
  effectiveDate: string;
  introduction: ReactNode;
  sections: readonly LegalSection[];
}) {
  return (
    <div id="top" className={pageStyles.landing}>
      <a className={pageStyles.skipLink} href="#main-content">
        Skip to content
      </a>
      <LandingHeader />
      <main id="main-content" className={styles.main} tabIndex={-1}>
        <div className={contactStyles.contact}>
          <header
            className={`${aboutStyles.layout} ${contactStyles.intro} ${styles.intro}`}
          >
            <span className={aboutStyles.dots} aria-hidden="true">
              {WORLDS.map(({ slug }) => (
                <span key={slug} data-world={slug} />
              ))}
            </span>
            <h1>{title}</h1>
            <p>
              <strong>{tagline}</strong>
            </p>
            <p className={styles.effectiveDate}>
              Effective Date:{" "}
              <time dateTime={effectiveDate}>
                {new Intl.DateTimeFormat("en-US", {
                  dateStyle: "long",
                  timeZone: "UTC",
                }).format(new Date(effectiveDate))}
              </time>
            </p>
          </header>
        </div>

        <div className={`${aboutStyles.layout} ${styles.policyLayout}`}>
          <details className={styles.mobileContents}>
            <summary>On this page</summary>
            <nav aria-label="On this page">
              <SectionLinks sections={sections} />
            </nav>
          </details>
          <nav className={styles.desktopContents} aria-label="On this page">
            <h2>On this page</h2>
            <SectionLinks sections={sections} />
          </nav>

          <article className={styles.policy} aria-label={title}>
            {introduction}
            {sections.map(({ id, title, body }, index) => (
              <section key={id} className={styles.section}>
                <h2 id={id} tabIndex={-1}>
                  {index + 1}. {title}
                </h2>
                {body}
              </section>
            ))}
          </article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
