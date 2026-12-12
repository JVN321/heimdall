export type AccountRole = "GUEST" | "STAFF" | "PROPERTY_ADMIN" | "GROUP_ADMIN";

export type AuthenticatedAccount = {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
  groupId: string;
  cageMemberId: string | null;
};
