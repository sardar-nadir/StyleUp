import type { EmailMessage } from "@/infrastructure/email";

/** Escapes text for HTML bodies. Links are only ever placed in `href` after this. */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function layout(heading: string, intro: string, action: string, url: string) {
  const safeUrl = escapeHtml(url);
  return {
    text: `${heading}\n\n${intro}\n\n${action}: ${url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111">
<h1 style="font-size:20px">${escapeHtml(heading)}</h1>
<p>${escapeHtml(intro)}</p>
<p><a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#111;color:#fff;text-decoration:none;border-radius:6px">${escapeHtml(action)}</a></p>
<p style="color:#555;font-size:13px">If the button does not work, copy this link into your browser:<br>${safeUrl}</p>
<p style="color:#555;font-size:13px">If you did not request this, you can ignore this email.</p>
</body></html>`,
  };
}

export function verificationEmail(to: string, url: string): EmailMessage {
  return {
    to,
    subject: "Verify your StyleUp email",
    ...layout(
      "Verify your email",
      "Confirm your email address to finish setting up your StyleUp account. This link expires in 1 hour.",
      "Verify email",
      url,
    ),
  };
}

export function passwordResetEmail(to: string, url: string): EmailMessage {
  return {
    to,
    subject: "Reset your StyleUp password",
    ...layout(
      "Reset your password",
      "We received a request to reset your password. This link expires in 1 hour and can be used once.",
      "Choose a new password",
      url,
    ),
  };
}
