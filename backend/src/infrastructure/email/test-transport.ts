import type { EmailMessage, EmailTransport } from "./types";

/**
 * Captures messages in memory. Selected automatically only when
 * NODE_ENV=test (see index.ts), so no real email is ever sent by the test suite.
 */
const mailbox: EmailMessage[] = [];

export const testMailbox = {
  all: (): readonly EmailMessage[] => mailbox,
  to: (address: string) =>
    mailbox.filter((m) => m.to.toLowerCase() === address.toLowerCase()),
  clear: () => {
    mailbox.length = 0;
  },
  /** First URL in the most recent message to `address`. */
  lastLink: (address: string): string | undefined => {
    const message = mailbox
      .filter((m) => m.to === address.toLowerCase())
      .at(-1);
    return message?.text.match(/https?:\/\/\S+/)?.[0];
  },
};

export function createTestTransport(): EmailTransport {
  return {
    async send(message) {
      mailbox.push({ ...message, to: message.to.toLowerCase() });
    },
  };
}
