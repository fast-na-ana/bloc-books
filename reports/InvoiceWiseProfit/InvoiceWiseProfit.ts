import { t } from 'fyo';
import { Action } from 'fyo/model/types';
import { DateTime } from 'luxon';
import { getLastPurchaseRate } from 'models/helpers';
import { ModelNameEnum } from 'models/types';
import { Money } from 'pesa';
import getCommonExportActions from 'reports/commonExporter';
import { Report } from 'reports/Report';
import { ColumnField, ReportData, ReportRow } from 'reports/types';
import { Field } from 'schemas/types';
import { QueryFilter } from 'utils/db/types';

/**
 * Profit earned on each sale invoice (requirements section 6).
 *
 * Cost is what the item was most recently purchased for, the same basis the
 * below-cost warning uses, so the two always agree. Items never purchased
 * count as zero cost and are therefore all profit.
 */
export class InvoiceWiseProfit extends Report {
  static title = t`Invoice-wise Profit`;
  static reportName = 'invoice-wise-profit';
  loading = false;

  fromDate?: string;
  toDate?: string;
  party?: string;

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
    const filters: QueryFilter = { submitted: true, cancelled: false };
    if (this.party) {
      filters.party = this.party;
    }

    const invoices = (await this.fyo.db.getAllRaw(ModelNameEnum.SalesInvoice, {
      fields: ['name', 'date', 'party', 'netTotal'],
      filters,
    })) as { name: string; date: string; party: string; netTotal: string }[];

    const from = this.fromDate ? new Date(this.fromDate).valueOf() : -Infinity;
    const to = this.toDate ? new Date(this.toDate).valueOf() : Infinity;

    const inRange = invoices.filter(({ date }) => {
      const when = new Date(date).valueOf();
      return when >= from && when <= to;
    });

    if (!inRange.length) {
      return [];
    }

    const lines = (await this.fyo.db.getAllRaw(ModelNameEnum.SalesInvoiceItem, {
      fields: ['parent', 'item', 'quantity'],
      filters: { parent: ['in', inRange.map(({ name }) => name)] },
    })) as { parent: string; item: string; quantity: number }[];

    const costCache: Record<string, Money> = {};
    const costByInvoice: Record<string, Money> = {};

    for (const line of lines) {
      if (costCache[line.item] === undefined) {
        costCache[line.item] =
          (await getLastPurchaseRate(this.fyo, line.item)) ?? this.fyo.pesa(0);
      }

      const lineCost = costCache[line.item]!.mul(line.quantity ?? 0);
      costByInvoice[line.parent] = (
        costByInvoice[line.parent] ?? this.fyo.pesa(0)
      ).add(lineCost);
    }

    inRange.sort(
      (a, b) => new Date(b.date).valueOf() - new Date(a.date).valueOf()
    );

    return inRange.map((invoice) => {
      const revenue = this.fyo.pesa(invoice.netTotal);
      const cost = costByInvoice[invoice.name] ?? this.fyo.pesa(0);
      return this._getRow(invoice, revenue, cost);
    });
  }

  _getRow(
    invoice: { name: string; date: string; party: string },
    revenue: Money,
    cost: Money
  ): ReportRow {
    const profit = revenue.sub(cost);
    return {
      cells: [
        {
          value: this.fyo.format(new Date(invoice.date), 'Date'),
          rawValue: invoice.date,
          width: 1,
        },
        { value: invoice.name, rawValue: invoice.name, width: 1 },
        { value: invoice.party, rawValue: invoice.party, width: 1.2 },
        {
          value: this.fyo.format(revenue, 'Currency'),
          rawValue: revenue.float,
          align: 'right',
          width: 1,
        },
        {
          value: this.fyo.format(cost, 'Currency'),
          rawValue: cost.float,
          align: 'right',
          width: 1,
        },
        {
          value: this.fyo.format(profit, 'Currency'),
          rawValue: profit.float,
          align: 'right',
          width: 1,
          bold: true,
          color: profit.isNegative() ? 'red' : 'green',
        },
      ],
    };
  }

  getColumns(): ColumnField[] {
    return [
      { label: t`Date`, fieldname: 'date', fieldtype: 'Date', width: 1 },
      { label: t`Invoice`, fieldname: 'invoice', fieldtype: 'Data', width: 1 },
      { label: t`Customer`, fieldname: 'party', fieldtype: 'Data', width: 1.2 },
      {
        label: t`Revenue`,
        fieldname: 'revenue',
        fieldtype: 'Currency',
        width: 1,
      },
      { label: t`Cost`, fieldname: 'cost', fieldtype: 'Currency', width: 1 },
      {
        label: t`Profit`,
        fieldname: 'profit',
        fieldtype: 'Currency',
        width: 1,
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
