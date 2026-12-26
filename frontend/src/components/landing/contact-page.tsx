"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { RequestError, write } from "@/lib/styleup-api";

import { FAQ, type World } from "./content";
import { LandingHeader } from "./landing-header";
import { Footer } from "./landing-page";
import pageStyles from "./landing-page.module.css";
import styles from "./contact-page.module.css";

type Topic = "idea" | "problem" | "question" | "partnership" | "praise";
type Role = "client" | "professional" | "curious";

/** Each kind of message has its own card, colour and writing prompt. */
const TOPICS: {
  value: Topic;
  title: string;
  line: string;
  world: World["slug"];
  prompt: string;
  placeholder: string;
}[] = [
  {
    value: "idea",
    title: "An idea",
    line: "Something StyleUp should do, or do better.",
    world: "eyes",
    prompt: "What should StyleUp do?",
    placeholder: "I’d love to be able to…",
  },
  {
    value: "problem",
    title: "A problem",
    line: "Something broke or didn’t make sense.",
    world: "makeup",
    prompt: "What went wrong?",
    placeholder: "I tried to… and then…",
  },
  {
    value: "question",
    title: "A question",
    line: "About booking, waitlists, GlowID or anything else.",
    world: "hair",
    prompt: "What would you like to know?",
    placeholder: "How does…",
  },
  {
    value: "partnership",
    title: "Working together",
    line: "Salons, brands, educators or press.",
    world: "skin",
    prompt: "Tell us about you and what you have in mind.",
    placeholder: "I run… and I’d like to…",
  },
  {
    value: "praise",
    title: "Kind words",
    line: "Something you liked. We’d love to hear it.",
    world: "nails",
    prompt: "What did you like?",
    placeholder: "I really liked…",
  },
];

const ROLES: { value: Role; label: string }[] = [
  { value: "client", label: "A client" },
  { value: "professional", label: "A beauty professional" },
  { value: "curious", label: "Just curious" },
];

/** The people StyleUp is built with, each with a way into the note above. */
const AUDIENCES: {
  title: string;
  line: string;
  asks: string[];
  world: World["slug"];
  action: string;
  topic: Topic;
  role?: Role;
}[] = [
  {
    title: "Clients",
    line: "Tell us how you find, save and book beauty today, and where it gets in the way. Your ideas shape what GlowFeed and Booking become.",
    asks: [
      "How you find someone new",
      "What you save for later",
      "What makes booking hard",
    ],
    world: "eyes",
    action: "Share an idea",
    topic: "idea",
    role: "client",
  },
  {
    title: "Beauty professionals",
    line: "Tell us about your services, your clients and the tools you use now. StyleUp should fit the way you already work, not replace it.",
    asks: [
      "The services you offer",
      "How clients book you today",
      "The tools you’d keep",
    ],
    world: "hair",
    action: "Tell us how you work",
    topic: "idea",
    role: "professional",
  },
  {
    title: "Salons, brands and press",
    line: "Running a salon, teaching, building a beauty brand or writing about beauty? We’d like to hear what you have in mind.",
    asks: ["Salons and teams", "Education and training", "Brands and press"],
    world: "skin",
    action: "Talk about working together",
    topic: "partnership",
  },
];

/** Answers people look for before writing, from the landing page FAQ. */
const QUICK_ANSWERS = [
  "What is StyleUp?",
  "Can I book an appointment?",
  "How can professionals join?",
  "Who can see my profile and visits?",
].map((question) => FAQ.find((item) => item.question === question)!);

const MAX_MESSAGE = 2000;
const MIN_MESSAGE = 10;

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent" }
  | { kind: "error"; message: string };

function failureMessage(error: unknown) {
  if (!(error instanceof RequestError)) {
    return "We couldn’t reach StyleUp. Check your connection and try again.";
  }
  if (error.status === 429) {
    const minutes = Math.max(
      1,
      Math.ceil((error.retryAfterSeconds ?? 60) / 60),
    );
    return `You’ve sent several messages in a short time. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
  }
  if (error.status === 503) {
    return "StyleUp can’t receive messages yet. Your note is still here, so try again later.";
  }
  if (error.status === 422 && error.fields.includes("email")) {
    return "That email address doesn’t look right. Check it, or turn off the reply.";
  }
  return "Your message wasn’t sent. Try again in a moment.";
}

/** Pick what the message is about, then write it on that topic's card. */
export function ContactPage() {
  const [topic, setTopic] = useState<Topic>();
  const [role, setRole] = useState<Role>();
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [hint, setHint] = useState<string>();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const panel = useRef<HTMLDivElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  const chosen = TOPICS.find(({ value }) => value === topic);

  function choose(value: Topic, from?: { role?: Role }) {
    // After a sent message, a new choice starts a fresh note.
    if (status.kind === "sent") reset();
    else if (status.kind !== "sending") setStatus({ kind: "idle" });
    setTopic(value);
    if (from?.role) setRole(from.role);
    setHint(undefined);
    requestAnimationFrame(() => {
      panel.current?.scrollIntoView({ block: from ? "start" : "nearest" });
      messageField.current?.focus({ preventScroll: true });
    });
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!topic || status.kind === "sending") return;
    if (message.trim().length < MIN_MESSAGE) {
      setHint(`Write a little more: at least ${MIN_MESSAGE} characters.`);
      messageField.current?.focus();
      return;
    }
    if (reply && !email.trim()) {
      setHint("Add the email address we should reply to.");
      emailField.current?.focus();
      return;
    }
    setHint(undefined);
    setStatus({ kind: "sending" });
    try {
      await write("/api/v1/contact", {
        topic,
        ...(role && { role }),
        message: message.trim(),
        ...(reply && { email: email.trim(), name: name.trim() }),
        website: honeypot.current?.value ?? "",
      });
      setStatus({ kind: "sent" });
      requestAnimationFrame(() => {
        panel.current?.scrollIntoView({ block: "nearest" });
        sentHeading.current?.focus({ preventScroll: true });
      });
    } catch (error) {
      setStatus({ kind: "error", message: failureMessage(error) });
    }
  }

  function reset() {
    setRole(undefined);
    setMessage("");
    setReply(false);
    setEmail("");
    setName("");
    setHint(undefined);
    setStatus({ kind: "idle" });
  }

  function startOver() {
    reset();
    setTopic(undefined);
    requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>("[data-topic-card]")?.focus(),
    );
  }

  return (
    <div id="top" className={pageStyles.landing}>
      <a className={pageStyles.skipLink} href="#main-content">
        Skip to content
      </a>
      <LandingHeader />
      <main id="main-content">
        <section className={styles.contact} aria-labelledby="contact-heading">
          <div className={styles.layout}>
            <div className={styles.intro}>
              <h1 id="contact-heading">Talk to StyleUp</h1>
              <p>
                Pick what your message is about and write it in your own words.
                It goes to the StyleUp team.
              </p>
            </div>

            <ul
              className={styles.topics}
              data-compact={chosen ? "" : undefined}
              aria-label="What your message is about"
            >
              {TOPICS.map(({ value, title, line, world }) => (
                <li key={value} data-world={world}>
                  <button
                    type="button"
                    data-topic-card=""
                    aria-pressed={topic === value}
                    aria-controls={chosen ? "contact-panel" : undefined}
                    onClick={() => choose(value)}
                  >
                    <strong>{title}</strong>
                    <span className={styles.line}>{line}</span>
                  </button>
                </li>
              ))}
            </ul>

            {chosen && (
              <div
                id="contact-panel"
                ref={panel}
                className={styles.panel}
                data-world={chosen.world}
              >
                {status.kind === "sent" ? (
                  <div className={styles.sent}>
                    <span className={styles.sentMark} aria-hidden="true" />
                    <h2 ref={sentHeading} tabIndex={-1}>
                      Sent. Thank you.
                    </h2>
                    <p>
                      Your message is with the StyleUp team.
                      {reply && ` Any reply will go to ${email.trim()}.`}
                    </p>
                    <button
                      type="button"
                      className={styles.light}
                      onClick={startOver}
                    >
                      Write another message
                    </button>
                  </div>
                ) : (
                  <form className={styles.note} onSubmit={send} noValidate>
                    <span className={styles.kicker}>{chosen.title}</span>
                    <label htmlFor="contact-message">{chosen.prompt}</label>
                    <div className={styles.write}>
                      <textarea
                        id="contact-message"
                        ref={messageField}
                        value={message}
                        maxLength={MAX_MESSAGE}
                        rows={6}
                        placeholder={chosen.placeholder}
                        onChange={(event) => {
                          setMessage(event.target.value);
                          setHint(undefined);
                        }}
                        aria-describedby="contact-count"
                      />
                      <span id="contact-count" className={styles.count}>
                        {message.length} of {MAX_MESSAGE} characters
                      </span>
                    </div>

                    <div className={styles.side}>
                      <fieldset className={styles.choices}>
                        <legend>
                          I’m <small>(optional)</small>
                        </legend>
                        <div>
                          {ROLES.map(({ value, label }) => (
                            <button
                              key={value}
                              type="button"
                              aria-pressed={role === value}
                              onClick={() =>
                                setRole(role === value ? undefined : value)
                              }
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </fieldset>

                      <div className={styles.reply}>
                        <button
                          type="button"
                          className={styles.toggle}
                          aria-pressed={reply}
                          onClick={() => {
                            setReply(!reply);
                            if (!reply)
                              requestAnimationFrame(() =>
                                emailField.current?.focus(),
                              );
                          }}
                        >
                          <span className={styles.switch} aria-hidden="true" />
                          I’d like a reply
                        </button>
                        {reply && (
                          <div className={styles.fields}>
                            <label>
                              <span>Email</span>
                              <input
                                ref={emailField}
                                type="email"
                                autoComplete="email"
                                inputMode="email"
                                maxLength={254}
                                value={email}
                                onChange={(event) => {
                                  setEmail(event.target.value);
                                  setHint(undefined);
                                }}
                              />
                            </label>
                            <label>
                              <span>
                                Name <small>(optional)</small>
                              </span>
                              <input
                                autoComplete="name"
                                maxLength={80}
                                value={name}
                                onChange={(event) =>
                                  setName(event.target.value)
                                }
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Hidden from people; automated senders fill it in. */}
                      <input
                        ref={honeypot}
                        className={styles.trap}
                        name="website"
                        tabIndex={-1}
                        autoComplete="off"
                        aria-hidden="true"
                      />

                      <div className={styles.actions}>
                        <button
                          type="submit"
                          className={styles.send}
                          aria-disabled={status.kind === "sending"}
                        >
                          {status.kind === "sending"
                            ? "Sending…"
                            : "Send to StyleUp"}
                        </button>
                        <p className={styles.status} role="status">
                          {hint ??
                            (status.kind === "error" ? status.message : "")}
                        </p>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="contact-people">
          <div className={styles.layout}>
            <div className={styles.head}>
              <h2 id="contact-people">Who we’re listening to</h2>
              <p>
                StyleUp is starting with real relationships: listening to
                professionals and clients, and building a more connected beauty
                world together.
              </p>
            </div>
            <ul className={styles.people}>
              {AUDIENCES.map(
                ({
                  title,
                  line,
                  asks,
                  world,
                  action,
                  topic: about,
                  role: who,
                }) => (
                  <li key={title} data-world={world}>
                    <h3>{title}</h3>
                    <p>{line}</p>
                    <ul className={styles.asks} aria-label="For example">
                      {asks.map((ask) => (
                        <li key={ask}>{ask}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className={styles.personAction}
                      onClick={() => choose(about, { role: who })}
                    >
                      {action}
                    </button>
                  </li>
                ),
              )}
            </ul>
          </div>
        </section>

        <section
          className={`${styles.section} ${styles.answers}`}
          aria-labelledby="contact-answers"
        >
          <div className={`${styles.layout} ${styles.answersLayout}`}>
            <div className={styles.head}>
              <h2 id="contact-answers">Quick answers</h2>
              <p>
                The questions people ask most before they write. The rest are in
                the <Link href="/#faq">full FAQ</Link>.
              </p>
            </div>
            <div className={pageStyles.faqItems}>
              {QUICK_ANSWERS.map(({ question, answer }, index) => (
                <details
                  name="contact-faq"
                  key={question}
                  data-world={TOPICS[index % TOPICS.length]!.world}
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
      </main>
      <Footer />
    </div>
  );
}
