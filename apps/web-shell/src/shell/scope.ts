import type { AccountRole } from "../lib/auth.js";

/**
 * Pinned prop contract shared with mfe-loyalty, mfe-shows and mfe-limits.
 *
 * Every field is optional: each remote is also mounted standalone by its own
 * dev entry, and the shell can render before `properties` resolves. The shell
 * only sends what it actually knows, so a widget never invents a property
 * scope on its own.
 */
export type ShellScope = {
  accountId?: string;
  role?: AccountRole;
  propertyId?: string;
  propertySlug?: string;
  propertyName?: string;
  /**
   * Which destination is hosting mfe-shows: `book` (guest booking), `desk`
   * (staff check-in) or `events` (staff hosting workspace).
   */
  tab?: "book" | "desk" | "events";
};
