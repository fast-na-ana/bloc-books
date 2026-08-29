/**
 * Same-day auto-grouping (checklist B9).
 *
 * When a customer buys again on a day they already have an open invoice for,
 * the new lines are appended to that invoice instead of a second one being
 * raised, so the day ends with one consolidated invoice per customer.
 *
 * Two things stop a merge, and either one raises a fresh invoice instead:
 *
 * - The day's invoice has already been paid, in whole or in part. Merging
 *   would change an amount the customer has settled.
 * - The day's invoice has been submitted. The framework treats a submitted
 *   invoice as issued and refuses further edits (`Doc.canEdit` is false once
 *   submitted), so merging would mean reversing posted ledger entries.
 */
import { t } from 'fyo';
import { Doc } from 'fyo/model/doc';
import { Invoice } from 'models/baseModels/Invoice/Invoice';
import { ModelNameEnum } from 'models/types';
import { fyo } from 'src/initFyo';
import { showDialog } from './interactive';

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Fields that identify a row rather than describe it, which must not be
 * carried across to the invoice being merged into.
 */
const ROW_IDENTITY_FIELDS = [
  'name',
  'parent',
  'parentSchemaName',
  'parentFieldname',
  'idx',
];

/**
 * Invoices that already have money against them. Merging into one would
 * change an amount the customer has settled, so they are never a target.
 */
async function getPaidInvoiceNames(
  invoiceNames: string[]
): Promise<Set<string>> {
  if (!invoiceNames.length) {
    return new Set();
  }

  const links = (await fyo.db.getAllRaw(ModelNameEnum.PaymentFor, {
    fields: ['referenceName', 'parent'],
    filters: { referenceName: ['in', invoiceNames] },
  })) as { referenceName: string; parent: string }[];

  if (!links.length) {
    return new Set();
  }

  const livePayments = (await fyo.db.getAllRaw(ModelNameEnum.Payment, {
    fields: ['name'],
    filters: {
      name: ['in', links.map(({ parent }) => parent)],
      cancelled: false,
    },
  })) as { name: string }[];

  const liveNames = new Set(livePayments.map(({ name }) => name));

  return new Set(
    links
      .filter(({ parent }) => liveNames.has(parent))
      .map(({ referenceName }) => referenceName)
  );
}

async function findOpenInvoiceForDay(
  party: string,
  date: Date
): Promise<string | null> {
  const candidates = (await fyo.db.getAllRaw(ModelNameEnum.SalesInvoice, {
    fields: ['name', 'date'],
    filters: { party, submitted: false, cancelled: false },
  })) as { name: string; date: string }[];

  const sameDay = candidates.filter(({ date: existing }) =>
    isSameCalendarDay(new Date(existing), date)
  );

  if (!sameDay.length) {
    return null;
  }

  const paid = await getPaidInvoiceNames(sameDay.map(({ name }) => name));
  const mergeable = sameDay.find(({ name }) => !paid.has(name));

  return mergeable?.name ?? null;
}

/**
 * Returns the name of the invoice the lines were merged into, or null if
 * nothing was merged and the document should be saved normally.
 */
export async function mergeIntoSameDayInvoice(
  doc: Doc
): Promise<string | null> {
  if (doc.schemaName !== ModelNameEnum.SalesInvoice || !doc.notInserted) {
    return null;
  }

  const party = doc.party as string | undefined;
  const date = doc.date as Date | undefined;
  const rows = (doc as Invoice).items ?? [];

  if (!party || !date || !rows.length) {
    return null;
  }

  const targetName = await findOpenInvoiceForDay(party, date);
  if (!targetName) {
    return null;
  }

  const shouldMerge = await showDialog({
    title: t`Merge with today's invoice?`,
    detail: t`${party} already has an open invoice today (${targetName}). These items can be added to it instead of raising a second invoice.`,
    type: 'info',
    buttons: [
      { label: t`Merge`, action: () => true, isPrimary: true },
      { label: t`Keep separate`, action: () => false, isEscape: true },
    ],
  });

  if (!shouldMerge) {
    return null;
  }

  const target = (await fyo.doc.getDoc(
    ModelNameEnum.SalesInvoice,
    targetName
  )) as Invoice;

  for (const row of rows) {
    const values = row.getValidDict(true, true);
    for (const field of ROW_IDENTITY_FIELDS) {
      delete values[field];
    }

    await target.append('items', values);
  }

  await target.sync();
  return target.name ?? null;
}
