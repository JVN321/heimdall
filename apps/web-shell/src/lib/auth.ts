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

export type Property = {
  id: string;
  slug: string;
  name: string;
  occupancyPct: number | null;
};

/** Root "shell" keys let sign-out drop every other cache without touching auth. */
export const shellQueryKeys = {
  me: ["shell", "me"] as const,
  properties: ["shell", "properties"] as const,
};

const ACCOUNT_FIELDS = "id email displayName role propertyId";

const ME_QUERY = `query Me { me { ${ACCOUNT_FIELDS} } }`;

const PROPERTIES_QUERY = `query Properties { properties { id slug name occupancyPct } }`;

const LOGIN_MUTATION = `mutation Login($email: String!, $password: String!) {
  login(email: $email, password: $password) { ${ACCOUNT_FIELDS} }
}`;

const LOGOUT_MUTATION = `mutation Logout { logout }`;

export async function fetchMe(): Promise<Account | null> {
  const data = await graphqlRequest<{ me: Account | null }>(ME_QUERY);
  return data.me;
}

export async function fetchProperties(): Promise<Property[]> {
  const data = await graphqlRequest<{ properties: Property[] }>(PROPERTIES_QUERY);
  return data.properties;
}

export async function login(input: { email: string; password: string }): Promise<Account> {
  const data = await graphqlRequest<{ login: Account }>(LOGIN_MUTATION, {
    email: input.email,
    password: input.password,
  });
  return data.login;
}

export async function logout(): Promise<void> {
  await graphqlRequest<{ logout: boolean }>(LOGOUT_MUTATION);
}

export type DemoAccount = {
  label: string;
  email: string;
  detail: string;
};

export const DEMO_PASSWORD = "demo1234";

export const demoAccounts: readonly DemoAccount[] = [
  { label: "Guest", email: "guest@demo.resort", detail: "Ava Chen · Gold member" },
  { label: "Staff", email: "staff@demo.resort", detail: "Marina Bay front desk" },
  { label: "Admin", email: "admin@demo.resort", detail: "Group-wide operations" },
];
