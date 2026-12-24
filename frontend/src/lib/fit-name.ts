import type { CSSProperties } from "react";

/**
 * Sets `--longest-word`, the character count of a name's longest word, so CSS
 * can size a large name to keep every word whole inside its container.
 */
export function fitName(name: string) {
  const longest = Math.max(1, ...name.split(/\s+/).map((w) => [...w].length));
  return { "--longest-word": longest } as CSSProperties;
}
