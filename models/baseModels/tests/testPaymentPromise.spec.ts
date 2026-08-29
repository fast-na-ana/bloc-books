import { PaymentPromise } from 'models/baseModels/PaymentPromise/PaymentPromise';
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

test('setup for payment promise tests', async () => {
  await setupInstance(getTestDbPath(), getTestSetupWizardOptions(), fyo);
  await fyo.doc
    .getNewDoc(ModelNameEnum.Party, { name: 'Promiser', role: 'Customer' })
    .sync();
});

function promise(data: Record<string, unknown>) {
  return fyo.doc.getNewDoc(ModelNameEnum.PaymentPromise, {
    party: 'Promiser',
    date: new Date(),
    note: 'Said they would pay after the weekend',
    ...data,
  }) as PaymentPromise;
}

test('a promise is logged against a party', async (t) => {
  const doc = promise({});
  await doc.sync();

  t.ok(doc.name, 'it saves');
  t.equal(doc.party, 'Promiser', 'it is tied to the party');
  t.ok(doc.date, 'it is dated');
});

test('isDue reflects the follow up date', (t) => {
  t.notOk(promise({ followUpDate: undefined }).isDue, 'no follow up, not due');
  t.notOk(
    promise({ followUpDate: new Date(Date.now() + 3 * DAY) }).isDue,
    'a future follow up is not due yet'
  );
  t.ok(
    promise({ followUpDate: new Date(Date.now() - DAY) }).isDue,
    'a past follow up is due'
  );
  t.ok(
    promise({ followUpDate: new Date() }).isDue,
    'a follow up due today counts as due'
  );
  t.notOk(
    promise({ followUpDate: new Date(Date.now() - DAY), settled: true }).isDue,
    'a settled promise is never due'
  );
  t.end();
});

test('a note is required', async (t) => {
  const doc = promise({ note: '' });
  try {
    await doc.sync();
    t.fail('a promise without a note should not save');
  } catch (error) {
    t.ok(
      String((error as Error).message).length,
      'saving without a note is refused'
    );
  }
});

test('close test instance', async (t) => {
  await fyo.close();
  t.end();
});
