import { webcrypto } from 'crypto';
import {
  hashPassword,
  validateNewPassword,
  verifyPassword,
} from 'src/utils/passwordHash';
import setupInstance from 'src/setup/setupInstance';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from './helpers';

/**
 * The renderer provides Web Crypto as a global. Electron running as plain node
 * (how these tests execute) does not, so it is shimmed in here.
 */
if (!globalThis.crypto) {
  // @ts-ignore
  globalThis.crypto = webcrypto;
}

const ADMIN_PASSWORD = 'correct horse battery';
const fyo = getTestFyo();

test('hashPassword: salts each digest', async (t) => {
  const first = await hashPassword(ADMIN_PASSWORD);
  const second = await hashPassword(ADMIN_PASSWORD);

  t.notEqual(first, second, 'same password yields different digests');
  t.ok(
    first.startsWith('pbkdf2-sha256$'),
    'digest records the scheme it was made with'
  );
  t.equal(first.split('$').length, 4, 'digest has all four segments');
  t.notOk(
    first.includes(ADMIN_PASSWORD),
    'digest does not contain the plaintext'
  );
});

test('verifyPassword: accepts correct, rejects everything else', async (t) => {
  const stored = await hashPassword(ADMIN_PASSWORD);

  t.ok(await verifyPassword(ADMIN_PASSWORD, stored), 'correct password passes');
  t.notOk(await verifyPassword('wrong password', stored), 'wrong fails');
  t.notOk(await verifyPassword('', stored), 'empty fails');
  t.notOk(
    await verifyPassword(ADMIN_PASSWORD + ' ', stored),
    'trailing whitespace fails'
  );
});

test('verifyPassword: rejects malformed digests instead of throwing', async (t) => {
  for (const bad of ['', 'nonsense', 'a$b$c', 'md5$1$c2FsdA==$aGFzaA==']) {
    t.notOk(
      await verifyPassword(ADMIN_PASSWORD, bad),
      `rejects malformed digest: "${bad}"`
    );
  }
});

test('validateNewPassword', (t) => {
  t.ok(validateNewPassword('a', 'a'), 'too short is rejected');
  t.ok(validateNewPassword('longenough', 'different'), 'mismatch is rejected');
  t.equal(
    validateNewPassword('longenough', 'longenough'),
    null,
    'valid pair returns no error'
  );
  t.end();
});

test('setupInstance: stores a digest, never the plaintext', async (t) => {
  const options = getTestSetupWizardOptions();
  options.adminPassword = ADMIN_PASSWORD;

  await setupInstance(getTestDbPath(), options, fyo);

  const stored = fyo.singles.AccountingSettings?.adminPasswordHash as string;

  t.ok(stored, 'a hash was persisted during setup');
  t.notEqual(stored, ADMIN_PASSWORD, 'the plaintext was not stored');
  t.ok(
    await verifyPassword(ADMIN_PASSWORD, stored),
    'the stored hash verifies against the password given at setup'
  );
  t.notOk(
    await verifyPassword('not the password', stored),
    'the stored hash rejects a wrong password'
  );

  /**
   * The wizard collects the plaintext on a SetupWizard field. That doc is
   * never synced, so the password must not appear anywhere in the database.
   */
  const singleValues = (await fyo.db.getAllRaw('SingleValue', {
    fields: ['parent', 'fieldname', 'value'],
  })) as { parent: string; fieldname: string; value: unknown }[];

  const leaked = singleValues.filter(
    ({ value }) => typeof value === 'string' && value.includes(ADMIN_PASSWORD)
  );

  t.equal(
    leaked.length,
    0,
    'the plaintext password appears in no SingleValue row'
  );
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
