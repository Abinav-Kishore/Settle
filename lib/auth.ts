import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db, newId, nowIso } from "./db";

/**
 * Local authentication service.
 *
 * Passwords are hashed with scrypt + per-user salt. Sessions are opaque random
 * tokens; only their SHA-256 hash is stored, so a database leak does not expose
 * live sessions. The cookie is HttpOnly and SameSite=Lax.
 *
 * The service boundary (`registerUser`, `authenticate`, `getSessionUser`) is
 * what an Amazon Cognito adapter must implement. See lib/auth-cognito.ts and
 * docs/AWS.md.
 */

export type User = {
  id: string;
  email: string;
  name: string;
  businessName: string;
  createdAt: string;
};

const COOKIE = "settle_session";
const SESSION_DAYS = 30;
const SCRYPT_KEYLEN = 64;

type UserRow = {
  id: string;
  email: string;
  name: string;
  business_name: string;
  password_hash: string;
  created_at: string;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hash, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    businessName: row.business_name,
    createdAt: row.created_at,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function findUserByEmail(email: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(normalizeEmail(email)) as
    | UserRow
    | undefined;
}

export function registerUser(input: {
  email: string;
  name: string;
  businessName: string;
  password: string;
}): User {
  const email = normalizeEmail(input.email);
  if (findUserByEmail(email)) {
    throw new AuthError("An account with this email already exists.");
  }
  const row: UserRow = {
    id: newId(),
    email,
    name: input.name.trim(),
    business_name: input.businessName.trim(),
    password_hash: hashPassword(input.password),
    created_at: nowIso(),
  };
  db.prepare(
    `INSERT INTO users (id, email, name, business_name, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(row.id, row.email, row.name, row.business_name, row.password_hash, row.created_at);
  return toUser(row);
}

export function authenticate(email: string, password: string): User {
  const row = findUserByEmail(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new AuthError("Email or password is incorrect.");
  }
  return toUser(row);
}

export class AuthError extends Error {}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(hashToken(token), userId, expires.toISOString(), nowIso());

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  store.delete(COOKIE);
}

export async function getSessionUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;

  const session = db
    .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
    .get(hashToken(token)) as { user_id: string; expires_at: string } | undefined;
  if (!session) return null;

  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return null;
  }

  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id) as
    | UserRow
    | undefined;
  return row ? toUser(row) : null;
}

export function updateProfile(userId: string, input: { name: string; businessName: string }): void {
  db.prepare("UPDATE users SET name = ?, business_name = ? WHERE id = ?").run(
    input.name.trim(),
    input.businessName.trim(),
    userId
  );
}
