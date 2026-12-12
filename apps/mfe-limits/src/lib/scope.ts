/**
 * Session scope the shell hands to every federated widget (shared T3/T4/T5
 * contract). Play limits never read the property fields: the server stores one
 * limit row per account, group-wide, so forwarding a property would be a lie.
 */
export type ShellScope = {
  accountId?: string;
  role?: "GUEST" | "STAFF" | "PROPERTY_ADMIN" | "GROUP_ADMIN";
  propertyId?: string;
  propertySlug?: string;
  propertyName?: string;
};
