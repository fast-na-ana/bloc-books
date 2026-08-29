/**
 * Admin password storage and verification.
 *
 * The password is stored per company, in that company's own database, as a
 * salted PBKDF2-SHA256 digest on `AccountingSettings.adminPasswordHash`.
 * The plaintext password is never persisted.
 */
import { fyo } from 'src/initFyo';
import { hashPassword, verifyPassword } from './passwordHash';

export function getAdminPasswordHash(): string {
  const hash = fyo.singles.AccountingSettings?.adminPasswordHash;
  return typeof hash === 'string' ? hash : '';
}

export function isAdminPasswordSet(): boolean {
  return !!getAdminPasswordHash();
}

export async function setAdminPassword(password: string): Promise<void> {
  const settings = fyo.singles.AccountingSettings;
  if (!settings) {
    throw new Error('Cannot set admin password: no company is open.');
  }

  const hash = await hashPassword(password);
  await settings.setAndSync('adminPasswordHash', hash);
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const stored = getAdminPasswordHash();
  if (!stored) {
    return false;
  }

  return await verifyPassword(password, stored);
}
