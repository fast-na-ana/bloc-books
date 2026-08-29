/**
 * Password hashing primitives.
 *
 * Kept free of any `fyo` instance so that it can be used from `setupInstance`,
 * which also runs under the test and demo-company paths.
 *
 * Hashing uses the Web Crypto API, which is available both in dev (renderer
 * served from 127.0.0.1) and in production (the `app://` scheme is registered
 * as `secure` in main.ts), so no additional dependency is needed.
 */
import { t } from 'fyo';
import { MIN_ADMIN_PASSWORD_LENGTH } from 'fyo/utils/consts';

const SCHEME = 'pbkdf2-sha256';
const ITERATIONS = 210_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    KEY_BITS
  );

  return new Uint8Array(bits);
}

/**
 * Compare without leaking how many leading bytes matched.
 */
function equalInConstantTime(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    difference |= a[i]! ^ b[i]!;
  }

  return difference === 0;
}

/**
 * Returns a self describing digest: `scheme$iterations$salt$key`, so that the
 * work factor can be raised later without invalidating stored passwords.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await deriveKey(password, salt, ITERATIONS);

  return [SCHEME, ITERATIONS, toBase64(salt), toBase64(key)].join('$');
}

export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  /**
   * Web Crypto rejects a zero-length key, and an empty password can never be
   * correct anyway since `validateNewPassword` enforces a minimum length.
   */
  if (!password) {
    return false;
  }

  const parts = stored.split('$');
  if (parts.length !== 4) {
    return false;
  }

  const [scheme, rawIterations, rawSalt, rawKey] = parts as [
    string,
    string,
    string,
    string
  ];

  if (scheme !== SCHEME) {
    return false;
  }

  const iterations = Number(rawIterations);
  if (!Number.isInteger(iterations) || iterations < 1) {
    return false;
  }

  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = fromBase64(rawSalt);
    expected = fromBase64(rawKey);
  } catch {
    return false;
  }

  const actual = await deriveKey(password, salt, iterations);
  return equalInConstantTime(actual, expected);
}

/**
 * Returns an error message if the password is unusable, else `null`.
 */
export function validateNewPassword(
  password: string,
  confirmation: string
): string | null {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return t`Password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.`;
  }

  if (password !== confirmation) {
    return t`Passwords do not match.`;
  }

  return null;
}
