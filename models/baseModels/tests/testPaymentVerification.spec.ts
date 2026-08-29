import { Payment } from 'models/baseModels/Payment/Payment';
import { ModelNameEnum } from 'models/types';
import setupInstance from 'src/setup/setupInstance';
import test from 'tape';
import {
  getTestDbPath,
  getTestFyo,
  getTestSetupWizardOptions,
} from 'tests/helpers';

const fyo = getTestFyo();

test('setup for payment verification tests', async () => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);
  await fyo.doc
    .getNewDoc(ModelNameEnum.Party, { name: 'Payer', role: 'Customer' })
    .sync();
});

function newPayment(referenceId: string) {
  return fyo.doc.getNewDoc(ModelNameEnum.Payment, {
    party: 'Payer',
    paymentType: 'Receive',
    paymentMethod: 'Cash',
    account: 'Debtors',
    paymentAccount: 'Cash',
    amount: fyo.pesa(100),
    date: new Date('2026-08-01T00:00:00.000Z'),
    referenceId,
    referenceDate: new Date('2026-08-01T00:00:00.000Z'),
    recipientName: 'Payer',
  }) as Payment;
}

test('payment method type is mirrored onto the payment', async (t) => {
  const payment = newPayment('TID-001');
  await payment.runFormulas();
  t.equal(
    payment.paymentMethodType,
    'Cash',
    'a cash method is reflected so the form can switch fields'
  );
});

test('a transaction id can only be used once', async (t) => {
  const first = newPayment('TID-100');
  await first.sync();
  t.ok(first.name, 'the first payment with this TID saves');

  const second = newPayment('TID-100');
  try {
    await second.sync();
    t.fail('a duplicate transaction id should be blocked');
  } catch (error) {
    t.ok(
      String((error as Error).message).includes('TID-100'),
      'the duplicate is refused and the error names the TID'
    );
  }
});

test('a different transaction id is accepted', async (t) => {
  const payment = newPayment('TID-101');
  await payment.sync();
  t.ok(payment.name, 'a distinct TID saves normally');
});

test('re-saving the same payment does not clash with itself', async (t) => {
  const payment = newPayment('TID-102');
  await payment.sync();

  await payment.setAndSync('recipientName', 'Payer Renamed');
  t.equal(
    payment.recipientName,
    'Payer Renamed',
    'a payment can be edited without tripping its own TID'
  );
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
