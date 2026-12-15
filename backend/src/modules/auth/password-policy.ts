/**
 * Password rules. Length is the main control (NIST SP 800-63B): long passphrases
 * are welcome, composition rules are not imposed, and nothing is truncated:
 * Better Auth rejects an over-long password instead of cutting it.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Most-used passwords that still meet the length rule. Lowercase. */
const COMMON_PASSWORDS = new Set([
  "1234567890",
  "12345678910",
  "0123456789",
  "1q2w3e4r5t",
  "1qaz2wsx3edc",
  "abcdefghij",
  "abcd123456",
  "abc1234567",
  "asdfghjkl1",
  "asdfghjklqwerty",
  "football123",
  "iloveyou123",
  "iloveyou12",
  "letmein1234",
  "letmein123456",
  "password12",
  "password123",
  "password1234",
  "password12345",
  "password123456",
  "passw0rd123",
  "p@ssword123",
  "p@ssw0rd123",
  "qwerty1234",
  "qwerty12345",
  "qwerty123456",
  "qwertyuiop",
  "qwertyuiop1",
  "qwertyuiop123",
  "styleup123",
  "styleup1234",
  "styleup12345",
  "welcome123",
  "welcome1234",
  "welcome12345",
  "admin12345",
  "administrator",
  "changeme123",
  "trustno1234",
  "monkey12345",
  "dragon12345",
  "master12345",
  "superman123",
  "baseball123",
  "sunshine123",
  "princess123",
  "11111111111",
  "1111111111",
  "0000000000",
  "aaaaaaaaaa",
]);

export type PasswordProblem =
  | "too_short"
  | "too_long"
  | "too_common"
  | "contains_email"
  | "repeated_character";

export function checkPassword(
  password: string,
  context: { email?: string } = {},
): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "too_short";
  if (password.length > PASSWORD_MAX_LENGTH) return "too_long";
  if (/^(.)\1+$/u.test(password)) return "repeated_character";
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return "too_common";
  const local = context.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) {
    return "contains_email";
  }
  return null;
}

export const PASSWORD_PROBLEM_MESSAGES: Record<PasswordProblem, string> = {
  too_short: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  too_long: `Password must be at most ${PASSWORD_MAX_LENGTH} characters`,
  too_common: "Password is too common; choose a longer or less predictable one",
  contains_email: "Password must not contain your email address",
  repeated_character: "Password must not be a single repeated character",
};
