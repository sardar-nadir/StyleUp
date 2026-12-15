export type WorldCapability = "booking" | "content" | "waitlist";

/** Public. Capabilities are read from the database on every request. */
export interface WorldDto {
  slug: string;
  name: string;
  description: string | null;
  sortOrder: number;
  capabilities: Record<WorldCapability, boolean>;
}
