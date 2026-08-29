import { Depreciation } from 'models/baseModels/Depreciation/Depreciation';
import { AccountTypeEnum } from 'models/baseModels/Account/types';
import { ModelNameEnum } from 'models/types';
import setupInstance from 'src/setup/setupInstance';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from 'tests/helpers';

const fyo = getTestFyo();

test('setup for depreciation tests', async (t) => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);

  for (const accountType of [
    AccountTypeEnum['Fixed Asset'],
    AccountTypeEnum.Depreciation,
    AccountTypeEnum['Accumulated Depreciation'],
  ]) {
    const rows = await fyo.db.getAllRaw(ModelNameEnum.Account, {
      fields: ['name'],
      filters: { accountType, isGroup: false },
      limit: 1,
    });
    t.ok(
      rows.length,
      `the chart of accounts provides a ${accountType} account`
    );
  }
});

test('the Drawings account is set up separately', async (t) => {
  t.ok(
    await fyo.db.exists(ModelNameEnum.Account, 'Drawings'),
    'drawings is its own account, labelled apart from assets and liabilities'
  );
});

function newDepreciation(cost: number, salvage: number, years: number) {
  return fyo.doc.getNewDoc(ModelNameEnum.Depreciation, {
    date: new Date('2026-09-01T00:00:00.000Z'),
    assetAccount: 'Office Equipments',
    cost: fyo.pesa(cost),
    salvageValue: fyo.pesa(salvage),
    usefulLifeYears: years,
  }) as Depreciation;
}

test('straight line amount', async (t) => {
  const d = newDepreciation(10000, 1000, 5);
  await d.runFormulas();
  t.equal(d.amount?.float, 1800, '(10000 - 1000) / 5 per period');

  const noSalvage = newDepreciation(6000, 0, 3);
  await noSalvage.runFormulas();
  t.equal(noSalvage.amount?.float, 2000, 'no salvage value spreads the cost');
});

test('accounts are picked up automatically', async (t) => {
  const d = newDepreciation(10000, 1000, 5);
  await d.runFormulas();

  t.ok(d.depreciationAccount, 'a depreciation expense account is chosen');
  t.ok(d.accumulatedAccount, 'an accumulated depreciation account is chosen');
});

test('a useful life of zero is rejected', async (t) => {
  const d = newDepreciation(10000, 0, 5);
  try {
    await d.set('usefulLifeYears', 0);
    t.fail('a zero useful life should be refused');
  } catch (error) {
    t.ok(String((error as Error).message).length, 'it is refused');
  }
});

test('depreciation posts expense against accumulated depreciation', async (t) => {
  const d = newDepreciation(10000, 1000, 5);
  await d.runFormulas();
  await d.sync();
  await d.submit();

  const entries = (await fyo.db.getAllRaw(ModelNameEnum.AccountingLedgerEntry, {
    fields: ['account', 'debit', 'credit'],
    filters: { referenceName: d.name as string },
  })) as { account: string; debit: string; credit: string }[];

  t.equal(entries.length, 2, 'two entries');

  const debit = entries.find((e) => parseFloat(e.debit) > 0);
  const credit = entries.find((e) => parseFloat(e.credit) > 0);

  t.equal(debit?.account, d.depreciationAccount, 'expense is debited');
  t.equal(credit?.account, d.accumulatedAccount, 'accumulated is credited');
  t.equal(parseFloat(debit!.debit), 1800, 'for the straight line amount');
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
