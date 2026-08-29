import { Expense } from 'models/baseModels/Expense/Expense';
import { AccountRootTypeEnum } from 'models/baseModels/Account/types';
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

test('setup for expense tests', async (t) => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);

  const cash = (await fyo.db.getAllRaw(ModelNameEnum.Account, {
    fields: ['name'],
    filters: { accountType: 'Cash', isGroup: false },
    limit: 1,
  })) as { name: string }[];
  cashAccount = cash[0]!.name;

  const expense = (await fyo.db.getAllRaw(ModelNameEnum.Account, {
    fields: ['name'],
    filters: { rootType: AccountRootTypeEnum.Expense, isGroup: false },
    limit: 1,
  })) as { name: string }[];
  expenseAccount = expense[0]!.name;

  t.ok(cashAccount && expenseAccount, 'cash and expense accounts exist');
});

test('an expense posts a balanced two sided entry', async (t) => {
  const expense = fyo.doc.getNewDoc(ModelNameEnum.Expense, {
    date: new Date('2026-06-01T00:00:00.000Z'),
    expenseAccount,
    paymentAccount: cashAccount,
    amount: fyo.pesa(250),
    description: 'Office tea',
  }) as Expense;

  await expense.sync();
  await expense.submit();

  t.ok(expense.name, 'the expense is numbered and saved');

  const entries = (await fyo.db.getAllRaw(ModelNameEnum.AccountingLedgerEntry, {
    fields: ['account', 'debit', 'credit'],
    filters: { referenceName: expense.name as string },
  })) as { account: string; debit: string; credit: string }[];

  t.equal(entries.length, 2, 'exactly two ledger entries');

  const debit = entries.find((e) => parseFloat(e.debit) > 0);
  const credit = entries.find((e) => parseFloat(e.credit) > 0);

  t.equal(debit?.account, expenseAccount, 'the category account is debited');
  t.equal(credit?.account, cashAccount, 'the paying account is credited');
  t.equal(parseFloat(debit!.debit), 250, 'debited the full amount');
  t.equal(parseFloat(credit!.credit), 250, 'credited the full amount');
});

test('cancelling an expense reverses it', async (t) => {
  const expense = fyo.doc.getNewDoc(ModelNameEnum.Expense, {
    date: new Date('2026-06-02T00:00:00.000Z'),
    expenseAccount,
    paymentAccount: cashAccount,
    amount: fyo.pesa(75),
  }) as Expense;

  await expense.sync();
  await expense.submit();
  await expense.cancel();

  const entries = (await fyo.db.getAllRaw(ModelNameEnum.AccountingLedgerEntry, {
    fields: ['reverted'],
    filters: { referenceName: expense.name as string },
  })) as { reverted: number }[];

  t.ok(
    entries.length && entries.every((e) => !!e.reverted),
    'its ledger entries are reverted'
  );
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
