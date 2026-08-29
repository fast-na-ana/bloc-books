import { isOverCreditLimit } from 'models/baseModels/Party/Party';
import { ModelNameEnum } from 'models/types';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from './helpers';
import setupInstance from 'src/setup/setupInstance';

const fyo = getTestFyo();

test('setup for credit limit tests', async () => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);
});

test('isOverCreditLimit', (t) => {
  const money = (v: number) => fyo.pesa(v);

  t.notOk(
    isOverCreditLimit({
      creditLimit: undefined,
      outstandingAmount: money(500),
    }),
    'no limit set is never over limit'
  );
  t.notOk(
    isOverCreditLimit({ creditLimit: money(0), outstandingAmount: money(500) }),
    'a zero limit means no limit'
  );
  t.notOk(
    isOverCreditLimit({
      creditLimit: money(500),
      outstandingAmount: money(499),
    }),
    'under the limit is not flagged'
  );
  t.notOk(
    isOverCreditLimit({
      creditLimit: money(500),
      outstandingAmount: money(500),
    }),
    'exactly at the limit is not flagged'
  );
  t.ok(
    isOverCreditLimit({
      creditLimit: money(500),
      outstandingAmount: money(501),
    }),
    'a single unit over the limit is flagged'
  );
  t.notOk(
    isOverCreditLimit({
      creditLimit: money(500),
      outstandingAmount: undefined,
    }),
    'no outstanding amount is not flagged'
  );
  t.end();
});

test('creditLimit persists on Party', async (t) => {
  const party = fyo.doc.getNewDoc(ModelNameEnum.Party, {
    name: 'Credit Customer',
    role: 'Customer',
    creditLimit: fyo.pesa(1000),
  });

  await party.sync();

  const stored = await fyo.doc.getDoc(ModelNameEnum.Party, 'Credit Customer');
  t.equal(
    (stored.creditLimit as ReturnType<typeof fyo.pesa>).float,
    1000,
    'credit limit round trips through the database'
  );
});

test('setting a first credit limit is not gated', async (t) => {
  const party = fyo.doc.getNewDoc(ModelNameEnum.Party, {
    name: 'No Limit Yet',
    role: 'Customer',
  });
  await party.sync();

  /**
   * Going from "no limit" to a limit only tightens control, so it must not
   * require the admin password. If it did, this sync would hang or throw:
   * the guard's dialog cannot be shown outside the renderer.
   */
  await party.setAndSync('creditLimit', fyo.pesa(750));

  t.equal(
    (party.creditLimit as ReturnType<typeof fyo.pesa>).float,
    750,
    'first credit limit is set without a password prompt'
  );
});

test('re-saving without touching the credit limit is not gated', async (t) => {
  const party = await fyo.doc.getDoc(ModelNameEnum.Party, 'Credit Customer');

  await party.setAndSync('email', 'credit@customer.test');

  t.equal(
    party.email as string,
    'credit@customer.test',
    'an unrelated edit saves without a password prompt'
  );
  t.equal(
    (party.creditLimit as ReturnType<typeof fyo.pesa>).float,
    1000,
    'the credit limit is unchanged'
  );
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
