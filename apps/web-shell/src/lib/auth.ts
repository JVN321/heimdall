import { clearSessionToken, getSessionToken, setSessionToken, usesBearerTransport } from "@resort/ui";

import { graphqlRequest } from "./graphql.js";

/** Mirrors the `AccountRole` enum in the web BFF schema. */
export type AccountRole = "GUEST" | "STAFF" | "PROPERTY_ADMIN" | "GROUP_ADMIN";

export type Account = {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
};

export type PropertyStatus = "ACTIVE" | "PAUSED" | "ARCHIVED";

export type Property = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  status: PropertyStatus;
  offerTitle: string | null;
  occupancyPct: number | null;
  baseCoinsPerDollar: number;
  boostMultiplier: number;
  /** baseCoinsPerDollar × active boost — the number every guest screen quotes. */
  effectiveCoinsPerDollar: number;
};

/** One selection shared by every property-scoped screen and the remotes. */
export const PROPERTY_FIELDS =
  "id slug name timezone currency status offerTitle occupancyPct baseCoinsPerDollar boostMultiplier effectiveCoinsPerDollar";

/** Root "shell" keys let sign-out drop every other cache without touching auth. */
export const shellQueryKeys = {
  me: ["shell", "me"] as const,
  properties: ["shell", "properties"] as const,
};

const ACCOUNT_FIELDS = "id email displayName role propertyId";

const ME_QUERY = `query Me { me { ${ACCOUNT_FIELDS} } }`;

const PROPERTIES_QUERY = `query Properties { properties { ${PROPERTY_FIELDS} } }`;

const LOGIN_MUTATION = `mutation Login($email: String!, $password: String!) {
  login(email: $email, password: $password) { ${ACCOUNT_FIELDS} }
}`;

const LOGIN_TOKEN_MUTATION = `mutation LoginWithToken($email: String!, $password: String!) {
  loginWithToken(email: $email, password: $password) {
    token
    account { ${ACCOUNT_FIELDS} }
  }
}`;

const SIGNUP_TOKEN_MUTATION = `mutation SignUpWithToken($email: String!, $password: String!, $displayName: String!) {
  signUpWithToken(email: $email, password: $password, displayName: $displayName) {
    token
    account { ${ACCOUNT_FIELDS} }
  }
}`;

type AuthSession = { token: string; account: Account };

const SIGNUP_MUTATION = `mutation SignUp($email: String!, $password: String!, $displayName: String!) {
  signUp(email: $email, password: $password, displayName: $displayName) { ${ACCOUNT_FIELDS} }
}`;

const LOGOUT_MUTATION = `mutation Logout { logout }`;

const CHANGE_PASSWORD_MUTATION = `mutation ChangePassword($currentPassword: String!, $newPassword: String!) {
  changePassword(currentPassword: $currentPassword, newPassword: $newPassword)
}`;

const UPDATE_PROFILE_MUTATION = `mutation UpdateProfile($displayName: String!) {
  updateProfile(displayName: $displayName) { ${ACCOUNT_FIELDS} }
}`;

export async function fetchMe(): Promise<Account | null> {
  if (usesBearerTransport() && !getSessionToken()) {
    return null;
  }
  const data = await graphqlRequest<{ me: Account | null }>(ME_QUERY);
  return data.me;
}

export async function fetchProperties(): Promise<Property[]> {
  const data = await graphqlRequest<{ properties: Property[] }>(PROPERTIES_QUERY);
  return data.properties;
}

export async function login(input: { email: string; password: string }): Promise<Account> {
  if (usesBearerTransport()) {
    const data = await graphqlRequest<{ loginWithToken: AuthSession }>(LOGIN_TOKEN_MUTATION, {
      email: input.email,
      password: input.password,
    });
    setSessionToken(data.loginWithToken.token);
    return data.loginWithToken.account;
  }
  const data = await graphqlRequest<{ login: Account }>(LOGIN_MUTATION, {
    email: input.email,
    password: input.password,
  });
  return data.login;
}

/** Public self-registration. The server always creates a GUEST in the demo group. */
export async function signUp(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<Account> {
  if (usesBearerTransport()) {
    const data = await graphqlRequest<{ signUpWithToken: AuthSession }>(SIGNUP_TOKEN_MUTATION, {
      email: input.email,
      password: input.password,
      displayName: input.displayName,
    });
    setSessionToken(data.signUpWithToken.token);
    return data.signUpWithToken.account;
  }
  const data = await graphqlRequest<{ signUp: Account }>(SIGNUP_MUTATION, {
    email: input.email,
    password: input.password,
    displayName: input.displayName,
  });
  return data.signUp;
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<boolean> {
  const data = await graphqlRequest<{ changePassword: boolean }>(
    CHANGE_PASSWORD_MUTATION,
    input,
  );
  return data.changePassword;
}

export async function updateProfile(displayName: string): Promise<Account> {
  const data = await graphqlRequest<{ updateProfile: Account }>(UPDATE_PROFILE_MUTATION, {
    displayName,
  });
  return data.updateProfile;
}

export async function logout(): Promise<void> {
  try {
    await graphqlRequest<{ logout: boolean }>(LOGOUT_MUTATION);
  } finally {
    clearSessionToken();
  }
}

export type DemoAccountGroup = "Guests" | "Staff" | "Property admins" | "Group";

export type DemoAccount = {
  label: string;
  email: string;
  detail: string;
  group: DemoAccountGroup;
};

export const DEMO_PASSWORD = "demo1234";

export const DEMO_GROUPS: readonly DemoAccountGroup[] = [
  "Guests",
  "Staff",
  "Property admins",
  "Group",
];

export const demoAccounts: readonly DemoAccount[] = [
  {
    group: "Guests",
    label: "Aarav Sharma",
    email: "guest@demo.resort",
    detail: "Gold · 12,400 pts",
  },
  {
    group: "Guests",
    label: "Meera Iyer",
    email: "vip@demo.resort",
    detail: "Silver · 4,145 pts",
  },
  {
    group: "Staff",
    label: "Palm Cove Front Desk",
    email: "staff@demo.resort",
    detail: "Palm Cove Goa",
  },
  {
    group: "Staff",
    label: "Godavari Front Desk",
    email: "staff.riverbend@demo.resort",
    detail: "Godavari Grand Hyderabad",
  },
  {
    group: "Staff",
    label: "Himalayan Front Desk",
    email: "staff.summit@demo.resort",
    detail: "Himalayan Crest Manali",
  },
  {
    group: "Property admins",
    label: "Palm Cove Property Admin",
    email: "padmin@demo.resort",
    detail: "Palm Cove Goa",
  },
  {
    group: "Property admins",
    label: "Godavari Property Admin",
    email: "padmin.riverbend@demo.resort",
    detail: "Godavari Grand Hyderabad",
  },
  {
    group: "Property admins",
    label: "Himalayan Property Admin",
    email: "padmin.summit@demo.resort",
    detail: "Himalayan Crest Manali",
  },
  {
    group: "Group",
    label: "Group Admin",
    email: "admin@demo.resort",
    detail: "All properties",
  },
];
