import { Fyo, t } from 'fyo';
import { Doc } from 'fyo/model/doc';
import {
  Action,
  ColumnConfig,
  FiltersMap,
  FormulaMap,
  ListViewSettings,
  RenderData,
  ValidationMap,
} from 'fyo/model/types';
import {
  validateEmail,
  validatePhoneNumber,
} from 'fyo/model/validationFunction';
import { ValidationError } from 'fyo/utils/errors';
import { Money } from 'pesa';
import { PartyRole } from './types';
import { ModelNameEnum } from 'models/types';
import { isLoyaltyProgramExpiredAndMaxed } from 'models/helpers';

/**
 * A credit limit of zero (or unset) means "no limit", so only a positive limit
 * that the outstanding amount exceeds counts as over limit.
 */
export function isOverCreditLimit(row: Record<string, unknown>): boolean {
  const creditLimit = row.creditLimit as Money | undefined;
  const outstandingAmount = row.outstandingAmount as Money | undefined;

  if (!creditLimit?.gt || creditLimit.isZero()) {
    return false;
  }

  if (!outstandingAmount?.gt) {
    return false;
  }

  return outstandingAmount.gt(creditLimit);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Outstanding amount, shown in red once it exceeds the party's credit limit.
 */
function getOutstandingAmountColumn(fyo: Fyo): ColumnConfig {
  return {
    label: t`Outstanding Amount`,
    fieldname: 'outstandingAmount',
    fieldtype: 'Currency',
    render(row: RenderData) {
      const values = row as unknown as Record<string, unknown>;
      const formatted = escapeHtml(
        fyo.format(row.outstandingAmount ?? fyo.pesa(0), 'Currency')
      );

      if (!isOverCreditLimit(values)) {
        return { template: `<span>${formatted}</span>` };
      }

      const limit = fyo.format(row.creditLimit, 'Currency');
      const title = escapeHtml(t`Over the credit limit of ${limit}`);

      return {
        template:
          `<span class="text-red-600 dark:text-red-400 font-semibold" ` +
          `title="${title}">${formatted}</span>`,
      };
    },
  };
}

/**
 * Section 8: a customer counts as a late payer once their average payback
 * period passes the threshold in Accounting Settings. Setting the threshold
 * to zero turns the flag off.
 */
export function isLatePayer(
  row: Record<string, unknown>,
  latePayerDays: number
): boolean {
  if (!latePayerDays || latePayerDays <= 0) {
    return false;
  }

  const paybackDays = row.paybackDays;
  if (typeof paybackDays !== 'number') {
    return false;
  }

  return paybackDays > latePayerDays;
}

/**
 * Payback period, shown in red for late payers.
 */
function getPaybackDaysColumn(fyo: Fyo): ColumnConfig {
  return {
    label: t`Payback Days`,
    fieldname: 'paybackDays',
    fieldtype: 'Int',
    render(row: RenderData) {
      const values = row as unknown as Record<string, unknown>;
      const days = Number(row.paybackDays ?? 0);
      const threshold = Number(
        fyo.singles.AccountingSettings?.latePayerDays ?? 0
      );

      if (!isLatePayer(values, threshold)) {
        return { template: `<span>${days}</span>` };
      }

      const title = escapeHtml(
        t`Late payer: takes longer than ${String(threshold)} days on average`
      );

      return {
        template:
          `<span class="text-red-600 dark:text-red-400 font-semibold" ` +
          `title="${title}">${days}</span>`,
      };
    },
  };
}

export class Party extends Doc {
  role?: PartyRole;
  party?: string;
  defaultAccount?: string;
  loyaltyPoints?: number;
  creditLimit?: Money;
  paybackDays?: number;
  outstandingAmount?: Money;
  async updateOutstandingAmount() {
    /**
     * If Role === "Both" then outstanding Amount
     * will be the amount to be paid to the party.
     */

    const role = this.role as PartyRole;
    let outstandingAmount = this.fyo.pesa(0);

    if (role === 'Customer' || role === 'Both') {
      const outstandingReceive = await this._getTotalOutstandingAmount(
        'SalesInvoice'
      );
      outstandingAmount = outstandingAmount.add(outstandingReceive);
    }

    if (role === 'Supplier') {
      const outstandingPay = await this._getTotalOutstandingAmount(
        'PurchaseInvoice'
      );
      outstandingAmount = outstandingAmount.add(outstandingPay);
    }

    if (role === 'Both') {
      const outstandingPay = await this._getTotalOutstandingAmount(
        'PurchaseInvoice'
      );
      outstandingAmount = outstandingAmount.sub(outstandingPay);
    }

    await this.setAndSync({ outstandingAmount });

    if (role === 'Customer' || role === 'Both') {
      await this.updatePaybackDays();
    }
  }

  /**
   * Average days this customer takes to clear a sales invoice (section 8).
   * An unpaid invoice counts as days elapsed so far, so a customer sitting on
   * an old unpaid bill shows a rising number rather than none at all.
   */
  async updatePaybackDays() {
    const invoices = (await this.fyo.db.getAllRaw(ModelNameEnum.SalesInvoice, {
      fields: ['name', 'date', 'outstandingAmount'],
      filters: {
        party: this.name as string,
        submitted: true,
        cancelled: false,
      },
    })) as { name: string; date: string; outstandingAmount: string }[];

    if (!invoices.length) {
      await this.setAndSync({ paybackDays: 0 });
      return;
    }

    const settledOn = await this.#getSettlementDates(
      invoices.map(({ name }) => name)
    );

    const now = Date.now();
    const days = invoices.map(({ name, date, outstandingAmount }) => {
      const raised = new Date(date).valueOf();
      const isSettled = this.fyo.pesa(outstandingAmount).isZero();
      const cleared = isSettled ? settledOn[name] ?? now : now;
      return Math.max(0, Math.round((cleared - raised) / 86400000));
    });

    const average = days.reduce((a, b) => a + b, 0) / days.length;
    await this.setAndSync({ paybackDays: Math.round(average) });
  }

  /**
   * Latest payment date against each of the given invoices.
   */
  async #getSettlementDates(
    invoiceNames: string[]
  ): Promise<Record<string, number>> {
    const links = (await this.fyo.db.getAllRaw(ModelNameEnum.PaymentFor, {
      fields: ['referenceName', 'parent'],
      filters: { referenceName: ['in', invoiceNames] },
    })) as { referenceName: string; parent: string }[];

    if (!links.length) {
      return {};
    }

    const payments = (await this.fyo.db.getAllRaw(ModelNameEnum.Payment, {
      fields: ['name', 'date'],
      filters: {
        name: ['in', links.map(({ parent }) => parent)],
        cancelled: false,
      },
    })) as { name: string; date: string }[];

    const paidOn: Record<string, number> = {};
    for (const { name, date } of payments) {
      paidOn[name] = new Date(date).valueOf();
    }

    const settledOn: Record<string, number> = {};
    for (const { referenceName, parent } of links) {
      const when = paidOn[parent];
      if (when === undefined) {
        continue;
      }

      settledOn[referenceName] = Math.max(settledOn[referenceName] ?? 0, when);
    }

    return settledOn;
  }

  async updateLoyaltyPoints() {
    let loyaltyPoints = 0;

    if (this.role === 'Customer' || this.role === 'Both') {
      loyaltyPoints = await this._getTotalLoyaltyPoints();
    }

    await this.setAndSync({ loyaltyPoints });
  }

  async _getTotalLoyaltyPoints() {
    const loyaltyProgramName = this.loyaltyProgram as string;
    if (loyaltyProgramName) {
      const isExpiredAndMaxed = await isLoyaltyProgramExpiredAndMaxed(
        this.fyo,
        loyaltyProgramName
      );
      if (isExpiredAndMaxed) {
        return 0;
      }
    }

    const data = (await this.fyo.db.getAll(ModelNameEnum.LoyaltyPointEntry, {
      fields: ['name', 'loyaltyPoints', 'expiryDate', 'postingDate'],
      filters: {
        customer: this.name as string,
      },
    })) as {
      name: string;
      loyaltyPoints: number;
      expiryDate: Date;
      postingDate: Date;
    }[];

    const totalLoyaltyPoints = data.reduce((total, entry) => {
      if (entry.expiryDate > entry.postingDate) {
        return total + entry.loyaltyPoints;
      }

      return total;
    }, 0);

    return totalLoyaltyPoints;
  }

  async _getTotalOutstandingAmount(
    schemaName: 'SalesInvoice' | 'PurchaseInvoice'
  ) {
    const outstandingAmounts = await this.fyo.db.getAllRaw(schemaName, {
      fields: ['outstandingAmount'],
      filters: {
        submitted: true,
        cancelled: false,
        party: this.name as string,
      },
    });

    return outstandingAmounts
      .map(({ outstandingAmount }) =>
        this.fyo.pesa(outstandingAmount as number)
      )
      .reduce((a, b) => a.add(b), this.fyo.pesa(0));
  }

  formulas: FormulaMap = {
    defaultAccount: {
      formula: async () => {
        const role = this.role as PartyRole;
        if (role === 'Both') {
          return '';
        }

        let accountName = 'Debtors';
        if (role === 'Supplier') {
          accountName = 'Creditors';
        }

        const accountExists = await this.fyo.db.exists('Account', accountName);
        return accountExists ? accountName : '';
      },
      dependsOn: ['role'],
    },
    currency: {
      formula: () => {
        if (!this.currency) {
          return this.fyo.singles.SystemSettings!.currency as string;
        }
      },
    },
  };

  validations: ValidationMap = {
    email: validateEmail,
    phone: validatePhoneNumber,
  };

  static filters: FiltersMap = {
    defaultAccount: (doc: Doc) => {
      const role = doc.role as PartyRole;
      if (role === 'Both') {
        return {
          isGroup: false,
          accountType: ['in', ['Payable', 'Receivable']],
        };
      }

      return {
        isGroup: false,
        accountType: role === 'Customer' ? 'Receivable' : 'Payable',
      };
    },
  };

  static getListViewSettings(fyo: Fyo): ListViewSettings {
    return {
      columns: [
        'name',
        'email',
        'phone',
        'creditLimit',
        getOutstandingAmountColumn(fyo),
        getPaybackDaysColumn(fyo),
      ],
    };
  }

  async beforeSync() {
    await super.beforeSync();
    await this.#guardCreditLimitChange();
  }

  /**
   * Requirements section 8: credit limit changes require the admin password.
   *
   * Giving a limit to a party that has none yet is not a change to an existing
   * limit (and only tightens control), so it is not gated. Raising, lowering
   * or clearing an existing limit is.
   */
  async #guardCreditLimitChange() {
    if (this.notInserted) {
      return;
    }

    const rows = await this.fyo.db.getAllRaw(ModelNameEnum.Party, {
      fields: ['creditLimit'],
      filters: { name: this.name as string },
    });

    const previous = this.fyo.pesa(
      (rows[0]?.creditLimit as string | number) ?? 0
    );
    const next = this.creditLimit ?? this.fyo.pesa(0);

    if (previous.isZero() || previous.eq(next)) {
      return;
    }

    const { requireAdminPassword } = await import('src/utils/adminGuard');
    const isAllowed = await requireAdminPassword({
      detail: this.fyo.t`Changing the credit limit for ${
        this.name ?? ''
      } requires the admin password.`,
    });

    if (!isAllowed) {
      throw new ValidationError(
        this.fyo.t`Credit limit not changed: admin password required.`
      );
    }
  }

  static getActions(fyo: Fyo): Action[] {
    return [
      {
        label: fyo.t`Create Purchase`,
        condition: (doc: Doc) =>
          !doc.notInserted && (doc.role as PartyRole) !== 'Customer',
        action: async (partyDoc, router) => {
          const doc = fyo.doc.getNewDoc('PurchaseInvoice', {
            party: partyDoc.name,
            account: partyDoc.defaultAccount as string,
          });

          await router.push({
            path: `/edit/PurchaseInvoice/${doc.name!}`,
            query: {
              schemaName: 'PurchaseInvoice',
              values: {
                // @ts-ignore
                party: partyDoc.name!,
              },
            },
          });
        },
      },
      {
        label: fyo.t`View Purchases`,
        condition: (doc: Doc) =>
          !doc.notInserted && (doc.role as PartyRole) !== 'Customer',
        action: async (partyDoc, router) => {
          await router.push({
            path: '/list/PurchaseInvoice',
            query: { filters: JSON.stringify({ party: partyDoc.name }) },
          });
        },
      },
      {
        label: fyo.t`Create Sale`,
        condition: (doc: Doc) =>
          !doc.notInserted && (doc.role as PartyRole) !== 'Supplier',
        action: async (partyDoc, router) => {
          const doc = fyo.doc.getNewDoc('SalesInvoice', {
            party: partyDoc.name,
            account: partyDoc.defaultAccount as string,
          });

          await router.push({
            path: `/edit/SalesInvoice/${doc.name!}`,
            query: {
              schemaName: 'SalesInvoice',
              values: {
                // @ts-ignore
                party: partyDoc.name!,
              },
            },
          });
        },
      },
      {
        label: fyo.t`View Sales`,
        condition: (doc: Doc) =>
          !doc.notInserted && (doc.role as PartyRole) !== 'Supplier',
        action: async (partyDoc, router) => {
          await router.push({
            path: '/list/SalesInvoice',
            query: { filters: JSON.stringify({ party: partyDoc.name }) },
          });
        },
      },
    ];
  }
}
