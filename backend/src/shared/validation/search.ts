/** Escape LIKE wildcards before adding the surrounding substring wildcards. */
export function substringPattern(value: string) {
  return "%" + value.replace(/[\\%_]/g, "\\$&") + "%";
}
