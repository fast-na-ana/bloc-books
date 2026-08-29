import { Invoice } from 'models/baseModels/Invoice/Invoice';
import { getLastPurchaseRate } from 'models/helpers';
import setupInstance from 'src/setup/setupInstance';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from 'tests/helpers';

const fyo = getTestFyo();

test('setup for below cost tests', async () => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);

  await fyo.doc
    .getNewDoc('Party', { name: 'Cost Supplier', role: 'Both' })
    .sync();
  await fyo.doc
    .getNewDoc('Item', {
      name: 'Cog',
      rate: fyo.pesa(100),
      for: 'Both',
      incomeAccount: 'Sales',
      expenseAccount: 'Cost of Goods Sold',
      unit: 'Unit',
    })
    .sync();
});

test('getLastPurchaseRate with no purchase history', async (t) => {
  t.equal(
    await getLastPurchaseRate(fyo, 'Cog'),
    null,
    'an item never purchased has no cost to compare against'
  );
  t.equal(await getLastPurchaseRate(fyo, ''), null, 'no item, no rate');
});

test('getLastPurchaseRate reads through the parent invoice', async (t) => {
  const buy = async (rate: number, date: string) => {
    const pi = fyo.doc.getNewDoc('PurchaseInvoice', {
      party: 'Cost Supplier',
      account: 'Creditors',
      date: new Date(date),
    });
    await pi.append('items', {
      item: 'Cog',
      quantity: 1,
      rate: fyo.pesa(rate),
    });
    await pi.runFormulas();
    await pi.sync();
    await pi.submit();
  };

  await buy(100, '2026-01-10T00:00:00.000Z');

  const first = await getLastPurchaseRate(fyo, 'Cog');
  t.equal(first?.float, 100, 'picks up the only purchase');

  /**
   * Invoice items are child rows with no timestamps, so the latest purchase
   * has to be resolved via the parent invoice date, not row order.
   */
  await buy(120, '2026-02-20T00:00:00.000Z');
  await buy(90, '2026-01-15T00:00:00.000Z');

  const latest = await getLastPurchaseRate(fyo, 'Cog');
  t.equal(latest?.float, 120, 'uses the latest purchase by invoice date');
});

test('isBelowCost flags only sales priced under the last purchase', async (t) => {
  const soldAt = async (rate: number) => {
    const si = fyo.doc.getNewDoc('SalesInvoice', {
      party: 'Cost Supplier',
      account: 'Debtors',
      date: new Date('2026-03-01T00:00:00.000Z'),
    });
    await si.append('items', {
      item: 'Cog',
      quantity: 1,
      rate: fyo.pesa(rate),
    });
    await si.runFormulas();
    return (si as Invoice).items![0].isBelowCost;
  };

  t.equal(await soldAt(80), true, 'under the last purchase rate is flagged');
  t.equal(await soldAt(120), false, 'exactly at cost is not below cost');
  t.equal(await soldAt(200), false, 'above cost is not flagged');
});

test('purchases are never flagged below cost', async (t) => {
  const pi = fyo.doc.getNewDoc('PurchaseInvoice', {
    party: 'Cost Supplier',
    account: 'Creditors',
    date: new Date('2026-03-01T00:00:00.000Z'),
  });
  await pi.append('items', { item: 'Cog', quantity: 1, rate: fyo.pesa(10) });
  await pi.runFormulas();

  t.equal(
    (pi as Invoice).items![0].isBelowCost,
    false,
    'a purchase is not a below-cost sale'
  );
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
