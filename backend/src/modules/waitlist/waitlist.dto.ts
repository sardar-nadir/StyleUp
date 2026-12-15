export interface WaitlistEntryDto {
  world: { slug: string; name: string };
  /** Derived from the account's role, never from the request. */
  participantType: "client" | "professional";
  joinedAt: string;
}
