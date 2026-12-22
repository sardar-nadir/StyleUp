// Match the backend registration schema and Better Auth's email syntax.
const EMAIL =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export function emailProblem(input: string, registration = true) {
  const email = input.trim();
  if (!email) return "Enter your email address.";
  if (email.length > 254) return "Use 254 characters or fewer.";
  if (!registration) return "";
  const [local, domain] = email.split("@");
  if (
    !EMAIL.test(email) ||
    local.length > 64 ||
    domain.split(".").some((label) => label.length > 63 || label.endsWith("-"))
  ) {
    return "Enter a valid email address, such as name@example.com.";
  }
  return "";
}

const DOMAIN_SUGGESTIONS: ReadonlyMap<string, string> = new Map([
  ["gmail.con", "gmail.com"],
  ["gmial.com", "gmail.com"],
  ["gmai.com", "gmail.com"],
  ["hotmail.con", "hotmail.com"],
  ["outlook.con", "outlook.com"],
  ["yahoo.con", "yahoo.com"],
]);

export function suggestEmail(input: string) {
  const email = input.trim();
  if (emailProblem(email)) return;
  const [local, domain] = email.split("@");
  const correction = DOMAIN_SUGGESTIONS.get(domain.toLowerCase());
  if (correction) return `${local}@${correction}`;
}

export function nameProblem(input: string) {
  const name = input.trim();
  if (!name) return "Enter your full name.";
  if (name.length > 100) return "Use 100 characters or fewer.";
  if (/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(name))
    return "Enter a name without control characters or line breaks.";
  return "";
}

export function signupPasswordProblem(password: string, email: string) {
  if (password.length < 10 || password.length > 128)
    return password.length < 10
      ? "Use at least 10 characters."
      : "Use 128 characters or fewer.";
  if (/^(.)\1+$/u.test(password))
    return "Use more than one character in your password.";
  const local = email.toLowerCase().split("@")[0];
  if (local.length >= 4 && password.toLowerCase().includes(local))
    return "Choose a password that doesn’t contain the part of your email before @.";
  return "";
}
