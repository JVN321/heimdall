/**
 * Session scope handed down by the shell (T6 passes the live values).
 *
 * Every field is optional so the widget still works when it is mounted without
 * props (standalone dev entry) or before the shell has resolved a property.
 */
export type ShellScope = {
  accountId?: string;
  role?: "GUEST" | "STAFF" | "PROPERTY_ADMIN" | "GROUP_ADMIN";
  propertyId?: string;
  propertySlug?: string;
  propertyName?: string;
  /**
   * Destination the shell is rendering: "desk" when the Desk tab hosts this
   * remote, "events" for the staff events workspace, "book" otherwise.
   * Omitted in standalone dev.
   */
  tab?: "book" | "desk" | "events";
};
