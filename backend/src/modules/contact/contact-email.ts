import type { EmailMessage } from "@/infrastructure/email";

import type { ContactMessage } from "./contact.schemas";

const ROLE_LABELS = {
  client: "a client",
  professional: "a professional",
  curious: "someone curious about StyleUp",
} as const;

const TOPIC_LABELS = {
  idea: "Idea",
  problem: "Problem",
  question: "Question",
  partnership: "Partnership",
  praise: "Kind words",
} as const;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * The inbox copy of a contact-page message. Every visitor value is escaped in
 * the HTML part; the subject holds only fixed labels, never visitor text.
 */
export function contactEmail(to: string, input: ContactMessage): EmailMessage {
  const topic = TOPIC_LABELS[input.topic];
  const from = input.role ? `, from ${ROLE_LABELS[input.role]}` : "";
  const subject = `StyleUp contact: ${topic}${from}`;
  const reply = input.email
    ? `Reply to: ${input.email}`
    : "No reply address given.";
  const name = input.name ? `Name: ${input.name}` : "No name given.";

  const text = [subject, "", input.message, "", name, reply].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5">
<p style="color:#555">${escapeHtml(subject)}</p>
<p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>
<p style="color:#555">${escapeHtml(name)}<br>${escapeHtml(reply)}</p>
</div>`;

  return { to, subject, text, html, replyTo: input.email };
}
