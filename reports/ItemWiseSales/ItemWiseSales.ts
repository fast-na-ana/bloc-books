import { t } from 'fyo';
import { Action } from 'fyo/model/types';
import { ModelNameEnum } from 'models/types';
import { DateTime } from 'luxon';
import { Report } from 'reports/Report';
import { ColumnField, ReportData, ReportRow } from 'reports/types';
import { QueryFilter } from 'utils/db/types';
import getCommonExportActions from 'reports/commonExporter';
import { Field } from 'schemas/types';

interface SoldRow {
  invoice: string;
  date: string;
  party: string;
  item: string;
  quantity: number;
  rate: string;
  amount: string;
}

/**
 * Item wise sale ledger (requirements section 4). Filtering by party answers
 * "which items has this customer bought", filtering by item answers "who
 * bought this item", so one report covers both asks.
 */
export class ItemWiseSales extends Report {
  static title = t`Item-wise Sales`;
  static reportName = 'item-wise-sales';
  loading = false;

  fromDate?: string;
  toDate?: string;
  party?: string;
  item?: string;

  setDefaultFilters(): void {
    if (!this.toDate) {
      this.toDate = DateTime.now().plus({ days: 1 }).toISODate();
      this.fromDate = DateTime.now().minus({ years: 1 }).toISODate();
    }
  }

  async setReportData(): Promise<void> {
    this.loading = true;
    this.reportData = await this._getReportData();
    this.loading = false;
  }

  async _getReportData(): Promise<ReportData> {
    const invoiceFilters: QueryFilter = {
      submitted: true,
      cancelled: false,
    };

    if (this.party) {
      invoiceFilters.party = this.party;
    }

    const invoices = (await this.fyo.db.getAllRaw(ModelNameEnum.SalesInvoice, {
      fields: ['name', 'date', 'party'],
      filters: invoiceFilters,
    })) as { name: string; date: string; party: string }[];

    if (!invoices.length) {
      return [];
    }

    const byName: Record<string, { date: string; party: string }> = {};
    for (const { name, date, party } of invoices) {
      byName[name] = { date, party };
    }

    const itemFilters: QueryFilter = {
      parent: ['in', invoices.map(({ name }) => name)],
    };
    if (this.item) {
      itemFilters.item = this.item;
    }

    const lines = (await this.fyo.db.getAllRaw(ModelNameEnum.SalesInvoiceItem, {
      fields: ['parent', 'item', 'quantity', 'rate', 'amount'],
      filters: itemFilters,
    })) as {
      parent: string;
      item: string;
      quantity: number;
      rate: string;
      amount: string;
    }[];

    const from = this.fromDate ? new Date(this.fromDate).valueOf() : -Infinity;
    const to = this.toDate ? new Date(this.toDate).valueOf() : Infinity;

    const rows: SoldRow[] = [];
    for (const line of lines) {
      const parent = byName[line.parent];
      if (!parent) {
        continue;
      }

      const when = new Date(parent.date).valueOf();
      if (when < from || when > to) {
        continue;
      }

      rows.push({
        invoice: line.parent,
        date: parent.date,
        party: parent.party,
        item: line.item,
        quantity: line.quantity,
        rate: line.rate,
        amount: line.amount,
      });
    }

    rows.sort(
      (a, b) => new Date(b.date).valueOf() - new Date(a.date).valueOf()
    );

    return rows.map((row) => this._getRow(row));
  }

  _getRow(row: SoldRow): ReportRow {
    return {
      cells: [
        {
          value: this.fyo.format(new Date(row.date), 'Date'),
          rawValue: row.date,
          width: 1,
        },
        { value: row.invoice, rawValue: row.invoice, width: 1 },
        { value: row.party, rawValue: row.party, width: 1.2 },
        { value: row.item, rawValue: row.item, width: 1.2 },
        {
          value: String(row.quantity),
          rawValue: row.quantity,
          align: 'right',
          width: 0.6,
        },
        {
          value: this.fyo.format(this.fyo.pesa(row.rate), 'Currency'),
          rawValue: row.rate,
          align: 'right',
          width: 0.8,
        },
        {
          value: this.fyo.format(this.fyo.pesa(row.amount), 'Currency'),
          rawValue: row.amount,
          align: 'right',
          width: 0.8,
        },
      ],
    };
  }

  getColumns(): ColumnField[] {
    return [
      { label: t`Date`, fieldname: 'date', fieldtype: 'Date', width: 1 },
      { label: t`Invoice`, fieldname: 'invoice', fieldtype: 'Data', width: 1 },
      { label: t`Customer`, fieldname: 'party', fieldtype: 'Data', width: 1.2 },
      { label: t`Item`, fieldname: 'item', fieldtype: 'Data', width: 1.2 },
      {
        label: t`Quantity`,
        fieldname: 'quantity',
        fieldtype: 'Float',
        width: 0.6,
      },
      { label: t`Rate`, fieldname: 'rate', fieldtype: 'Currency', width: 0.8 },
      {
        label: t`Amount`,
        fieldname: 'amount',
        fieldtype: 'Currency',
        width: 0.8,
      },
    ];
  }

  getFilters(): Field[] {
    return [
      {
        fieldtype: 'Link',
        target: 'Party',
        placeholder: t`Customer`,
        label: t`Customer`,
        fieldname: 'party',
      } as Field,
      {
        fieldtype: 'Link',
        target: 'Item',
        placeholder: t`Item`,
        label: t`Item`,
        fieldname: 'item',
      } as Field,
      {
        fieldtype: 'Date',
        placeholder: t`From Date`,
        label: t`From Date`,
        fieldname: 'fromDate',
      } as Field,
      {
        fieldtype: 'Date',
        placeholder: t`To Date`,
        label: t`To Date`,
        fieldname: 'toDate',
      } as Field,
    ];
  }

  getActions(): Action[] {
    return getCommonExportActions(this);
  }
}
