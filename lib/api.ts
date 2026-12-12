import { NextResponse } from "next/server";
import { getSessionUser, type User } from "./auth";

export class ApiError extends Error {
  status: number;
  field?: string;
  constructor(status: number, message: string, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message, field: error.field }, { status: error.status });
  }
  console.error("[api]", error);
  return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
}

export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "You must sign in to continue.");
  return user;
}

/**
 * Same-origin check for state-changing requests. Session cookies are SameSite=Lax,
 * and this adds a second layer against cross-site form posts.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return; // non-browser client (curl, tests) — auth still applies
  const host = request.headers.get("host");
  try {
    if (!host || new URL(origin).host !== host) {
      throw new ApiError(403, "Request origin is not allowed.");
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(403, "Request origin is not allowed.");
  }
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.");
  }
}

export function assert(condition: unknown, message: string, field?: string): asserts condition {
  if (!condition) throw new ApiError(422, message, field);
}

export function requireString(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number } = {}
): string {
  const min = opts.min ?? 1;
  const max = opts.max ?? 500;
  const s = typeof value === "string" ? value.trim() : "";
  assert(s.length >= min, `${field} is required.`, field);
  assert(s.length <= max, `${field} is too long (max ${max}).`, field);
  return s;
}

export function optionalString(value: unknown, field: string, max = 2000): string {
  if (value === undefined || value === null) return "";
  const s = typeof value === "string" ? value.trim() : "";
  assert(s.length <= max, `${field} is too long (max ${max}).`, field);
  return s;
}

export function requireDate(value: unknown, field: string): string {
  const s = typeof value === "string" ? value.trim() : "";
  assert(/^\d{4}-\d{2}-\d{2}$/.test(s), `${field} must be a date.`, field);
  const d = new Date(`${s}T00:00:00Z`);
  assert(!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s, `${field} is not a valid date.`, field);
  return s;
}

export function requirePaise(value: unknown, field: string, opts: { positive?: boolean } = {}): number {
  const n = typeof value === "number" ? value : Number(value);
  assert(Number.isFinite(n), `${field} must be a number.`, field);
  const rounded = Math.round(n);
  assert(Number.isInteger(rounded) && rounded >= 0, `${field} must be zero or more.`, field);
  if (opts.positive) assert(rounded > 0, `${field} must be more than zero.`, field);
  return rounded;
}

export function requireEmail(value: unknown, field: string): string {
  const s = requireString(value, field, { max: 254 }).toLowerCase();
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), `Enter a valid email address.`, field);
  return s;
}

export function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string
): T {
  const s = typeof value === "string" ? value.trim() : "";
  assert((allowed as readonly string[]).includes(s), `Choose a valid ${field}.`, field);
  return s as T;
}

export const ALLOWED_UPLOAD_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
