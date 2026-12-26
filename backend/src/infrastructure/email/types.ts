export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Optional reply address: the provider sets it as Reply-To. */
  replyTo?: string;
}

/** Provider abstraction: swap Resend for another service without touching callers. */
export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}

/** Carries no provider response body: provider errors can echo addresses or keys. */
export class EmailDeliveryError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}
