import { Invoice } from 'models/baseModels/Invoice/Invoice';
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
let cashAccount = '';

test('setup for cash round off tests', async (t) => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);

  const cash = (await fyo.db.getAllRaw(ModelNameEnum.Account, {
    fields: ['name'],
    filters: { accountType: AccountTypeEnum.Cash, isGroup: false },
    limit: 1,
  })) as { name: string }[];
  cashAccount = cash[0]?.name ?? '';
  t.ok(cashAccount, 'the chart of accounts provides a cash account');

  await fyo.singles.Defaults?.setAndSync('salesPaymentAccount', cashAccount);

  await fyo.doc
    .getNewDoc('Party', { name: 'Walk In', role: 'Customer' })
    .sync();
  await fyo.doc
    .getNewDoc('Item', {
      name: 'Odd Priced Thing',
      rate: fyo.pesa(100.4),
      for: 'Both',
      incomeAccount: 'Sales',
      expenseAccount: 'Cost of Goods Sold',
      unit: 'Unit',
    })
    .sync();
});

async function salesTotal(makeAutoPayment: boolean, rate: number) {
  const si = fyo.doc.getNewDoc('SalesInvoice', {
    party: 'Walk In',
    account: 'Debtors',
    date: new Date('2026-05-01T00:00:00.000Z'),
    makeAutoPayment,
  }) as Invoice;

  await si.append('items', {
    item: 'Odd Priced Thing',
    quantity: 1,
    rate: fyo.pesa(rate),
  });
  await si.runFormulas();
  return si.grandTotal!.float;
}

test('cash sales round to the nearest whole number', async (t) => {
  t.equal(await salesTotal(true, 100.4), 100, 'rounds down');
  t.equal(await salesTotal(true, 100.6), 101, 'rounds up');
  t.equal(await salesTotal(true, 100.5), 101, 'rounds a half up');
  t.equal(await salesTotal(true, 100), 100, 'a whole total is untouched');
});

test('non cash sales keep their exact total', async (t) => {
  t.equal(
    await salesTotal(false, 100.4),
    100.4,
    'without immediate cash payment the total is not rounded'
  );
});

test('round off does not apply to purchases', async (t) => {
  await fyo.singles.Defaults?.setAndSync('purchasePaymentAccount', cashAccount);

  const pi = fyo.doc.getNewDoc('PurchaseInvoice', {
    party: 'Walk In',
    account: 'Creditors',
    date: new Date('2026-05-01T00:00:00.000Z'),
    makeAutoPayment: true,
  }) as Invoice;
  await pi.append('items', {
    item: 'Odd Priced Thing',
    quantity: 1,
    rate: fyo.pesa(100.4),
  });
  await pi.runFormulas();

  t.equal(pi.grandTotal!.float, 100.4, 'a cash purchase is not rounded');
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
