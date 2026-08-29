import { isInvoiceOverdue } from 'models/helpers';
import test from 'tape';
import {
  getTestFyo,
  getTestSetupWizardOptions,
  getTestDbPath,
} from 'tests/helpers';
import setupInstance from 'src/setup/setupInstance';

const fyo = getTestFyo();

function daysFromToday(days: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

test('setup for due date tests', async () => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);
});

test('isInvoiceOverdue', (t) => {
  const owed = fyo.pesa(100);
  const settled = fyo.pesa(0);

  t.notOk(
    isInvoiceOverdue({ dueDate: undefined, outstandingAmount: owed } as never),
    'no due date is never overdue'
  );
  t.notOk(
    isInvoiceOverdue({
      dueDate: daysFromToday(-5),
      outstandingAmount: settled,
    } as never),
    'a settled invoice is not overdue however old'
  );
  t.notOk(
    isInvoiceOverdue({
      dueDate: daysFromToday(0),
      outstandingAmount: owed,
    } as never),
    'due today is not yet overdue'
  );
  t.notOk(
    isInvoiceOverdue({
      dueDate: daysFromToday(1),
      outstandingAmount: owed,
    } as never),
    'due tomorrow is not overdue'
  );
  t.ok(
    isInvoiceOverdue({
      dueDate: daysFromToday(-1),
      outstandingAmount: owed,
    } as never),
    'due yesterday with money owed is overdue'
  );
  t.end();
});

test('dueDate defaults to the invoice date', async (t) => {
  const date = new Date('2026-03-04T00:00:00.000Z');
  const invoice = fyo.doc.getNewDoc('SalesInvoice', { date });
  await invoice.runFormulas();

  const dueDate = invoice.dueDate as Date | undefined;
  t.ok(dueDate, 'a due date is set without the user picking one');
  t.equal(
    dueDate?.toISOString().slice(0, 10),
    '2026-03-04',
    'it matches the invoice date'
  );
});

test('an explicit due date is kept', async (t) => {
  const invoice = fyo.doc.getNewDoc('SalesInvoice', {
    date: new Date('2026-03-04T00:00:00.000Z'),
    dueDate: new Date('2026-04-03T00:00:00.000Z'),
  });
  await invoice.runFormulas();

  t.equal(
    (invoice.dueDate as Date).toISOString().slice(0, 10),
    '2026-04-03',
    'the formula does not overwrite a chosen due date'
  );
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
