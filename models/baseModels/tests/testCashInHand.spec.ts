import { AccountTypeEnum } from 'models/baseModels/Account/types';
import { Expense } from 'models/baseModels/Expense/Expense';
import { ModelNameEnum } from 'models/types';
import setupInstance from 'src/setup/setupInstance';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from 'tests/helpers';

const fyo = getTestFyo();
let cashAccount = '';
let expenseAccount = '';

test('setup for cash in hand tests', async (t) => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);

  const cash = (await fyo.db.getAllRaw(ModelNameEnum.Account, {
    fields: ['name'],
    filters: { accountType: AccountTypeEnum.Cash, isGroup: false },
    limit: 1,
  })) as { name: string }[];
  cashAccount = cash[0]!.name;

  const expense = (await fyo.db.getAllRaw(ModelNameEnum.Account, {
    fields: ['name'],
    filters: { rootType: 'Expense', isGroup: false },
    limit: 1,
  })) as { name: string }[];
  expenseAccount = expense[0]!.name;

  t.equal(await fyo.db.getCashInHand(), 0, 'a new company starts at zero');
});

async function spend(amount: number) {
  const expense = fyo.doc.getNewDoc(ModelNameEnum.Expense, {
    date: new Date('2026-07-01T00:00:00.000Z'),
    expenseAccount,
    paymentAccount: cashAccount,
    amount: fyo.pesa(amount),
  }) as Expense;
  await expense.sync();
  await expense.submit();
  return expense;
}

test('cash spent reduces cash in hand', async (t) => {
  await spend(300);
  t.equal(await fyo.db.getCashInHand(), -300, 'paying out cash lowers it');

  await spend(200);
  t.equal(await fyo.db.getCashInHand(), -500, 'further spending accumulates');
});

test('cancelling an entry restores the balance', async (t) => {
  const expense = await spend(150);
  t.equal(await fyo.db.getCashInHand(), -650, 'included while submitted');

  await expense.cancel();
  t.equal(
    await fyo.db.getCashInHand(),
    -500,
    'reverted entries are excluded again'
  );
});

test('cash received raises cash in hand', async (t) => {
  const je = fyo.doc.getNewDoc(ModelNameEnum.JournalEntry, {
    date: new Date('2026-07-02T00:00:00.000Z'),
    entryType: 'Journal Entry',
  });
  await je.append('accounts', {
    account: cashAccount,
    debit: fyo.pesa(1000),
    credit: fyo.pesa(0),
  });
  await je.append('accounts', {
    account: expenseAccount,
    debit: fyo.pesa(0),
    credit: fyo.pesa(1000),
  });
  await je.sync();
  await je.submit();

  t.equal(await fyo.db.getCashInHand(), 500, 'money in raises the balance');
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
