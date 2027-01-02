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

const IGNORE = "If you did not request this, you can ignore this email.";
const FONT = "font-family:'DM Sans',Helvetica,Arial,sans-serif";
/** The six Beauty Worlds, as a stripe across the top of the card. */
const WORLDS = [
  "#4270de",
  "#ad519d",
  "#de5f6d",
  "#55a97f",
  "#7a5ade",
  "#dfa84b",
];

/**
 * Tables and inline styles, because mail apps drop modern CSS. The logo is a PNG
 * (many block SVG) on the link's own site, and its alt text stands in when
 * images are off. The link is only ever escaped, never changed.
 */
function layout(heading: string, intro: string, action: string, url: string) {
  const safeUrl = escapeHtml(url);
  const logo = escapeHtml(
    new URL("/styleup/email-logo.png", new URL(url).origin).toString(),
  );
  return {
    text: `${heading}\n\n${intro}\n\n${action}: ${url}\n\n${IGNORE}`,
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f0fa;${FONT};color:#111115">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f1f0fa">
<tr>
<td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr>
${WORLDS.map((color) => `<td width="16.66%" height="6" bgcolor="${color}" style="height:6px;font-size:0;line-height:0">&nbsp;</td>`).join("\n")}
</tr>
<tr>
<td colspan="6" style="padding:28px 32px 36px;${FONT};font-size:16px;line-height:1.55;color:#111115">
<img src="${logo}" alt="StyleUp" width="132" height="44" style="display:block;border:0;font-size:24px;font-weight:700;color:#111115">
<h1 style="margin:28px 0 12px;font-size:28px;line-height:1.2;font-weight:700;color:#111115">${escapeHtml(heading)}</h1>
<p style="margin:0 0 28px;color:#2e2e37">${escapeHtml(intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0">
<tr>
<td align="center" bgcolor="#6540d1" style="border-radius:999px;background:#6540d1 linear-gradient(105deg,#2f60dc,#6540d1 58%,#a13799);mso-padding-alt:15px 30px">
<a href="${safeUrl}" style="display:inline-block;padding:15px 30px;${FONT};font-size:16px;line-height:1.3;font-weight:700;color:#ffffff;text-decoration:none">${escapeHtml(action)}</a>
</td>
</tr>
</table>
<p style="margin:32px 0 0;padding-top:20px;border-top:1px solid #e3e2ee;font-size:13px;color:#4b5563">If the button does not work, copy this link into your browser:<br>
<a href="${safeUrl}" style="color:#5a3fc0;word-break:break-all">${safeUrl}</a></p>
<p style="margin:14px 0 0;font-size:13px;color:#4b5563">${IGNORE}</p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`,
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
