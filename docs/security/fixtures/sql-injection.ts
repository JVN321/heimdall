// INTENTIONALLY VULNERABLE — blocked-PR proof fixture.
//
// This file exists only on the local branch `security-demo/sql-injection`.
// It is never merged to `main`. See docs/security/BLOCKED-PR.md.

declare function query(statement: string): Promise<unknown>;

export async function findAccountByEmail(email: string) {
  // SQL injection: attacker-controlled `email` is interpolated into SQL text.
  const statement = `SELECT id, email FROM accounts WHERE email = '${email}'`;
  return query(statement);
}
