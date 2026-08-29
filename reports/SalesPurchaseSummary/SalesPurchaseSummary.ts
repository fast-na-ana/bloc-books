import { t } from 'fyo';
import { Action } from 'fyo/model/types';
import { DateTime } from 'luxon';
import { ModelNameEnum } from 'models/types';
import { Money } from 'pesa';
import getCommonExportActions from 'reports/commonExporter';
import { Report } from 'reports/Report';
import { ColumnField, ReportData, ReportRow } from 'reports/types';
import { Field } from 'schemas/types';

type Grouping = 'Monthly' | 'Yearly';

/**
 * Sales, purchases and the difference between them, rolled up by month or by
 * year (requirements section 6). One report covers both the month-wise and
 * year-wise asks through the grouping filter.
 */
export class SalesPurchaseSummary extends Report {
  static title = t`Sales, Purchase & Profit Summary`;
  static reportName = 'sales-purchase-summary';
  loading = false;

  fromDate?: string;
  toDate?: string;
  grouping: Grouping = 'Monthly';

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

  _periodOf(date: string): string {
    const when = DateTime.fromJSDate(new Date(date));
    return this.grouping === 'Yearly'
      ? when.toFormat('yyyy')
      : when.toFormat('yyyy-MM');
  }

  async _totalsBySchema(
    schemaName: ModelNameEnum
  ): Promise<Record<string, Money>> {
    const rows = (await this.fyo.db.getAllRaw(schemaName, {
      fields: ['date', 'netTotal'],
      filters: { submitted: true, cancelled: false },
    })) as { date: string; netTotal: string }[];

    const from = this.fromDate ? new Date(this.fromDate).valueOf() : -Infinity;
    const to = this.toDate ? new Date(this.toDate).valueOf() : Infinity;

    const totals: Record<string, Money> = {};
    for (const { date, netTotal } of rows) {
      const when = new Date(date).valueOf();
      if (when < from || when > to) {
        continue;
      }

      const period = this._periodOf(date);
      totals[period] = (totals[period] ?? this.fyo.pesa(0)).add(
        this.fyo.pesa(netTotal)
      );
    }

    return totals;
  }

  async _getReportData(): Promise<ReportData> {
    const sales = await this._totalsBySchema(ModelNameEnum.SalesInvoice);
    const purchases = await this._totalsBySchema(ModelNameEnum.PurchaseInvoice);

    const periods = [
      ...new Set([...Object.keys(sales), ...Object.keys(purchases)]),
    ].sort();

    if (!periods.length) {
      return [];
    }

    const rows = periods.map((period) =>
      this._getRow(
        period,
        sales[period] ?? this.fyo.pesa(0),
        purchases[period] ?? this.fyo.pesa(0)
      )
    );

    const totalSales = Object.values(sales).reduce(
      (a, b) => a.add(b),
      this.fyo.pesa(0)
    );
    const totalPurchases = Object.values(purchases).reduce(
      (a, b) => a.add(b),
      this.fyo.pesa(0)
    );

    const totalRow = this._getRow(t`Total`, totalSales, totalPurchases);
    totalRow.cells.forEach((cell) => (cell.bold = true));

    return [...rows, totalRow];
  }

  _getRow(period: string, sales: Money, purchases: Money): ReportRow {
    const profit = sales.sub(purchases);
    return {
      cells: [
        { value: period, rawValue: period, width: 1 },
        {
          value: this.fyo.format(sales, 'Currency'),
          rawValue: sales.float,
          align: 'right',
          width: 1,
        },
        {
          value: this.fyo.format(purchases, 'Currency'),
          rawValue: purchases.float,
          align: 'right',
          width: 1,
        },
        {
          value: this.fyo.format(profit, 'Currency'),
          rawValue: profit.float,
          align: 'right',
          width: 1,
          color: profit.isNegative() ? 'red' : 'green',
        },
      ],
    };
  }

  getColumns(): ColumnField[] {
    return [
      { label: t`Period`, fieldname: 'period', fieldtype: 'Data', width: 1 },
      { label: t`Sales`, fieldname: 'sales', fieldtype: 'Currency', width: 1 },
      {
        label: t`Purchases`,
        fieldname: 'purchases',
        fieldtype: 'Currency',
        width: 1,
      },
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
        fieldtype: 'Select',
        label: t`Grouping`,
        fieldname: 'grouping',
        options: [
          { label: t`Monthly`, value: 'Monthly' },
          { label: t`Yearly`, value: 'Yearly' },
        ],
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
