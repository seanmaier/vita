import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.ts';

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

const KEY_LENGTH = 64;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 10;
// scrypt hashes any length, but there's no reason to accept megabytes.
export const MAX_PASSWORD_LENGTH = 1024;

export interface User {
  id: number;
  username: string;
}

// Stored as `scrypt$<salt hex>$<hash hex>` so the format can change later
// without guessing what an old row contains.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

// Hashed against when the username doesn't exist, so a failed login takes
// the same time either way and doesn't reveal which usernames are taken.
const dummyHash = await hashPassword(randomBytes(16).toString('hex'));

/** Replaces a user's password and ends every session they have, on every device. */
export async function setPassword(userId: number, password: string): Promise<void> {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), userId);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export async function checkCredentials(username: string, password: string): Promise<User | null> {
  const row = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(username) as
    { id: number; username: string; password_hash: string } | undefined;
  const ok = await verifyPassword(password, row?.password_hash ?? dummyHash);
  return ok && row ? { id: row.id, username: row.username } : null;
}

// Only the token's hash is stored, so a leaked database can't be replayed
// as live sessions.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function createSession(userId: number): string {
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token),
    userId,
    Date.now() + SESSION_TTL_MS,
  );
  return token;
}

export function getSessionUser(token: string): User | null {
  const row = db
    .prepare(
      `SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), Date.now()) as User | undefined;
  return row ?? null;
}

// The prefix makes a leaked token recognisable (e.g. to secret scanners) and
// lets the server tell it apart from a session token at a glance.
const API_TOKEN_PREFIX = 'jat_';

// full:             everything under /api/v1 (scripts, assistants).
// job-leads:ingest: only adds job leads to the token owner (a script or worker; admins only).
// job-leads:radar:  adds, lists and rates job leads, lists and adds companies to assign
//                   them to, and reads the priorities and about-me it rates against (the
//                   unattended /stellenradar routine, which reads untrusted job ads).
// inbound:deliver:  delivers forwarded mail to any user (the mail worker; admins only).
export const TOKEN_SCOPES = ['full', 'job-leads:ingest', 'job-leads:radar', 'inbound:deliver'] as const;
export type TokenScope = (typeof TOKEN_SCOPES)[number];

export const isTokenScope = (value: string): value is TokenScope => (TOKEN_SCOPES as readonly string[]).includes(value);

// Every user may create these on the account page.
export const USER_TOKEN_SCOPES = ['full', 'job-leads:radar'] as const satisfies readonly TokenScope[];
// Only admins may: the worker scopes. inbound:deliver delivers mail to any
// user's address. Existing tokens of these scopes keep working either way.
export const ADMIN_TOKEN_SCOPES = [
  ...USER_TOKEN_SCOPES,
  'job-leads:ingest',
  'inbound:deliver',
] as const satisfies readonly TokenScope[];

/** Whether the user has the admin role. Read fresh each time, so revoking it takes effect at once. */
export function isAdmin(userId: number): boolean {
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as { role: string } | undefined;
  return row?.role === 'admin';
}

/** Grants or revokes the admin role; false if there is no such user. CLI only. */
export function setAdmin(username: string, admin: boolean): boolean {
  const { changes } = db
    .prepare('UPDATE users SET role = ? WHERE username = ?')
    .run(admin ? 'admin' : 'user', username);
  return Number(changes) > 0;
}

const JOB_LEAD_PATH = /^\/api\/v1\/job-leads\/\d+$/;

function radarAllows(method: string, path: string): boolean {
  switch (method) {
    case 'GET':
      return (
        path === '/api/v1/job-leads' ||
        path === '/api/v1/companies' ||
        path === '/api/v1/knowledge/priorities' ||
        path === '/api/v1/knowledge/about-me'
      );
    // Companies, so the radar can assign each lead to one; changing them stays with the user.
    case 'POST':
      return path === '/api/v1/job-leads' || path === '/api/v1/companies';
    case 'PATCH':
      return JOB_LEAD_PATH.test(path);
    default:
      return false;
  }
}

/** The scope a user asked for on the account page, if their role allows it. */
export function parseUserTokenScope(
  raw: unknown,
  admin: boolean,
): { ok: true; scope: TokenScope } | { ok: false; error: string } {
  const allowed: readonly string[] = admin ? ADMIN_TOKEN_SCOPES : USER_TOKEN_SCOPES;
  if (raw === undefined) return { ok: true, scope: 'full' };
  if (typeof raw === 'string' && allowed.includes(raw)) return { ok: true, scope: raw as TokenScope };
  return { ok: false, error: `Scope must be one of: ${allowed.join(', ')}.` };
}

/** Whether a token of this scope may call the given endpoint. Exact path match, on purpose. */
export function tokenAllows(scope: TokenScope, method: string, path: string): boolean {
  switch (scope) {
    case 'full':
      return path.startsWith('/api/v1/');
    case 'job-leads:ingest':
      return method.toUpperCase() === 'POST' && path === '/api/v1/job-leads';
    case 'job-leads:radar':
      return radarAllows(method.toUpperCase(), path);
    case 'inbound:deliver':
      return method.toUpperCase() === 'POST' && path === '/api/v1/inbound-mail';
    default:
      return false;
  }
}

export interface ApiTokenInfo {
  name: string;
  scope: TokenScope;
  created_at: string;
  last_used_at: string | null;
}

export const MAX_TOKEN_NAME_LENGTH = 64;
export const MAX_TOKENS_PER_USER = 20;

export type CreateApiTokenResult = { ok: true; token: string } | { ok: false; error: string; status: 400 | 409 };

const newApiToken = () => API_TOKEN_PREFIX + randomBytes(32).toString('base64url');

/**
 * Creates a named API token for a user and returns it; it can't be retrieved
 * again later. Shared by the CLI and the account page, so both apply the
 * same rules.
 */
export function createApiToken(userId: number, rawName: string, scope: TokenScope = 'full'): CreateApiTokenResult {
  if (!isTokenScope(scope)) return { ok: false, status: 400, error: `Unknown token scope "${scope}".` };
  const name = rawName.trim();
  if (!name) return { ok: false, status: 400, error: 'A token name is required.' };
  if (name.length > MAX_TOKEN_NAME_LENGTH) {
    return { ok: false, status: 400, error: `Token names can be at most ${MAX_TOKEN_NAME_LENGTH} characters.` };
  }
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM api_tokens WHERE user_id = ?').get(userId) as {
    count: number;
  };
  if (count >= MAX_TOKENS_PER_USER) {
    return { ok: false, status: 400, error: `At most ${MAX_TOKENS_PER_USER} tokens per user. Revoke one first.` };
  }
  const taken = db.prepare('SELECT 1 FROM api_tokens WHERE user_id = ? AND name = ?').get(userId, name);
  if (taken) return { ok: false, status: 409, error: `A token named "${name}" already exists.` };

  const token = newApiToken();
  db.prepare('INSERT INTO api_tokens (user_id, name, token_hash, scope) VALUES (?, ?, ?, ?)').run(
    userId,
    name,
    hashToken(token),
    scope,
  );
  return { ok: true, token };
}

/** The token's user and scope, plus the token's name (recorded as the author of what it changes). */
export function getApiToken(token: string): { user: User; scope: TokenScope; tokenName: string } | null {
  if (!token.startsWith(API_TOKEN_PREFIX)) return null;
  const hash = hashToken(token);
  const row = db
    .prepare(
      'SELECT u.id, u.username, t.scope, t.name FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?',
    )
    .get(hash) as { id: number; username: string; scope: TokenScope; name: string } | undefined;
  if (!row || !isTokenScope(row.scope)) return null;
  db.prepare("UPDATE api_tokens SET last_used_at = datetime('now') WHERE token_hash = ?").run(hash);
  return { user: { id: row.id, username: row.username }, scope: row.scope, tokenName: row.name };
}

export function listApiTokens(userId: number): ApiTokenInfo[] {
  return db
    .prepare('SELECT name, scope, created_at, last_used_at FROM api_tokens WHERE user_id = ? ORDER BY created_at')
    .all(userId) as unknown as ApiTokenInfo[];
}

/** Returns whether a token with that name existed. */
export function revokeApiToken(userId: number, name: string): boolean {
  return db.prepare('DELETE FROM api_tokens WHERE user_id = ? AND name = ?').run(userId, name).changes > 0;
}

export type RotateApiTokenResult = { ok: true; token: string } | { ok: false; error: string; status: 404 };

/**
 * Gives an existing token a new secret and returns it. Name and scope stay,
 * the old secret stops working at once; last use is reset so the owner can
 * see whether the new one has been picked up.
 */
export function rotateApiToken(userId: number, name: string): RotateApiTokenResult {
  const token = newApiToken();
  const { changes } = db
    .prepare('UPDATE api_tokens SET token_hash = ?, last_used_at = NULL WHERE user_id = ? AND name = ?')
    .run(hashToken(token), userId, name);
  return changes > 0 ? { ok: true, token } : { ok: false, status: 404, error: 'No such token.' };
}

export function deleteSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

export function deleteExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
}

// In-memory throttle per username: enough to stop online password guessing
// for a handful of accounts, and resets with the process, which is fine here.
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; since: number }>();

export function isLockedOut(username: string): boolean {
  const entry = failures.get(username.toLowerCase());
  if (!entry) return false;
  if (Date.now() - entry.since > LOCKOUT_MS) {
    failures.delete(username.toLowerCase());
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordFailure(username: string): void {
  const key = username.toLowerCase();
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.since > LOCKOUT_MS) failures.set(key, { count: 1, since: Date.now() });
  else entry.count++;
}

export function clearFailures(username: string): void {
  failures.delete(username.toLowerCase());
}
