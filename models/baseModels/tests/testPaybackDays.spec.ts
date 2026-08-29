import { Invoice } from 'models/baseModels/Invoice/Invoice';
import { isLatePayer, Party } from 'models/baseModels/Party/Party';
import { ModelNameEnum } from 'models/types';
import setupInstance from 'src/setup/setupInstance';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from 'tests/helpers';

const fyo = getTestFyo();
const DAY = 86400000;

test('setup for payback tests', async () => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);
  await fyo.doc
    .getNewDoc(ModelNameEnum.Party, { name: 'Slowpay', role: 'Customer' })
    .sync();
  await fyo.doc
    .getNewDoc(ModelNameEnum.Item, {
      name: 'Thing',
      rate: fyo.pesa(100),
      for: 'Both',
      incomeAccount: 'Sales',
      expenseAccount: 'Cost of Goods Sold',
      unit: 'Unit',
    })
    .sync();
});

test('isLatePayer', (t) => {
  t.notOk(isLatePayer({ paybackDays: 90 }, 0), 'a zero threshold disables it');
  t.notOk(isLatePayer({ paybackDays: 10 }, 30), 'inside the threshold is fine');
  t.notOk(isLatePayer({ paybackDays: 30 }, 30), 'exactly at it is not late');
  t.ok(isLatePayer({ paybackDays: 31 }, 30), 'past it is late');
  t.notOk(isLatePayer({}, 30), 'no figure yet is not late');
  t.end();
});

async function raiseInvoice(daysAgo: number) {
  const date = new Date(Date.now() - daysAgo * DAY);
  const si = fyo.doc.getNewDoc(ModelNameEnum.SalesInvoice, {
    party: 'Slowpay',
    account: 'Debtors',
    date,
  });
  await si.append('items', {
    item: 'Thing',
    quantity: 1,
    rate: fyo.pesa(100),
  });
  await si.runFormulas();
  await si.sync();
  await si.submit();
  return si as Invoice;
}

test('an unpaid invoice counts days elapsed so far', async (t) => {
  await raiseInvoice(20);

  const party = (await fyo.doc.getDoc(ModelNameEnum.Party, 'Slowpay')) as Party;
  await party.updatePaybackDays();

  t.equal(party.paybackDays, 20, 'twenty days outstanding reads as twenty');
});

test('paying an invoice fixes its payback period', async (t) => {
  const invoice = await raiseInvoice(10);

  const payment = invoice.getPayment()!;
  payment.date = new Date(Date.now() - 6 * DAY);
  await payment.sync();
  await payment.submit();

  const party = (await fyo.doc.getDoc(ModelNameEnum.Party, 'Slowpay')) as Party;
  await party.updatePaybackDays();

  /**
   * One invoice still unpaid at 20 days, one raised 10 days ago and settled
   * 4 days later, so the average is 12.
   */
  t.equal(party.paybackDays, 12, 'averages settled and outstanding invoices');
});

test('a customer with no invoices has no payback period', async (t) => {
  await fyo.doc
    .getNewDoc(ModelNameEnum.Party, { name: 'Fresh', role: 'Customer' })
    .sync();

  const party = (await fyo.doc.getDoc(ModelNameEnum.Party, 'Fresh')) as Party;
  await party.updatePaybackDays();

  t.equal(party.paybackDays, 0, 'reads zero rather than failing');
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
