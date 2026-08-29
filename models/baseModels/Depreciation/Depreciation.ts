import { Fyo, t } from 'fyo';
import {
  Action,
  DefaultMap,
  FiltersMap,
  FormulaMap,
  ListViewSettings,
  ValidationMap,
} from 'fyo/model/types';
import { ValidationError } from 'fyo/utils/errors';
import { DocValue } from 'fyo/core/types';
import {
  getDocStatus,
  getLedgerLinkAction,
  getNumberSeries,
  getStatusText,
  statusColor,
} from 'models/helpers';
import { Transactional } from 'models/Transactional/Transactional';
import { Money } from 'pesa';
import { AccountTypeEnum } from '../Account/types';
import { LedgerPosting } from '../../Transactional/LedgerPosting';

/**
 * Straight line depreciation on a fixed asset (requirements section 7).
 *
 * One entry is one period's charge: the depreciation expense is debited and
 * accumulated depreciation credited, so the asset's carrying value falls on
 * the balance sheet without touching the asset account itself.
 */
export class Depreciation extends Transactional {
  date?: Date;
  assetAccount?: string;
  cost?: Money;
  salvageValue?: Money;
  usefulLifeYears?: number;
  amount?: Money;
  depreciationAccount?: string;
  accumulatedAccount?: string;

  async getPosting() {
    const posting: LedgerPosting = new LedgerPosting(this, this.fyo);
    const amount = this.amount as Money;

    await posting.debit(this.depreciationAccount!, amount);
    await posting.credit(this.accumulatedAccount!, amount);

    return posting;
  }

  formulas: FormulaMap = {
    amount: {
      /**
       * Straight line: the depreciable base spread evenly over the asset's
       * useful life. Only this method is offered.
       */
      formula: () => {
        const cost = this.cost;
        const years = this.usefulLifeYears ?? 0;
        if (!cost || years <= 0) {
          return this.fyo.pesa(0);
        }

        const salvage = this.salvageValue ?? this.fyo.pesa(0);
        return cost.sub(salvage).div(years);
      },
      dependsOn: ['cost', 'salvageValue', 'usefulLifeYears'],
    },
    depreciationAccount: {
      formula: async () =>
        this.depreciationAccount ??
        (await this.#findAccount(AccountTypeEnum.Depreciation)),
      dependsOn: ['assetAccount', 'cost'],
    },
    accumulatedAccount: {
      formula: async () =>
        this.accumulatedAccount ??
        (await this.#findAccount(AccountTypeEnum['Accumulated Depreciation'])),
      dependsOn: ['assetAccount', 'cost'],
    },
  };

  async #findAccount(accountType: string): Promise<string> {
    const accounts = (await this.fyo.db.getAllRaw('Account', {
      fields: ['name'],
      filters: { accountType, isGroup: false },
      limit: 1,
    })) as { name: string }[];

    return accounts[0]?.name ?? '';
  }

  validations: ValidationMap = {
    usefulLifeYears: (value: DocValue) => {
      if (typeof value === 'number' && value <= 0) {
        throw new ValidationError(t`Useful life must be at least one year.`);
      }
    },
    salvageValue: (value: DocValue) => {
      const salvage = value as Money;
      if (this.cost && salvage?.gt && salvage.gt(this.cost)) {
        throw new ValidationError(
          t`Salvage value cannot be more than the cost.`
        );
      }
    },
  };

  static defaults: DefaultMap = {
    numberSeries: (doc) => getNumberSeries(doc.schemaName, doc.fyo),
    date: () => new Date(),
  };

  static filters: FiltersMap = {
    numberSeries: () => ({ referenceType: 'Depreciation' }),
    assetAccount: () => ({
      isGroup: false,
      accountType: AccountTypeEnum['Fixed Asset'],
    }),
    depreciationAccount: () => ({
      isGroup: false,
      accountType: AccountTypeEnum.Depreciation,
    }),
    accumulatedAccount: () => ({
      isGroup: false,
      accountType: AccountTypeEnum['Accumulated Depreciation'],
    }),
  };

  static getActions(fyo: Fyo): Action[] {
    return [getLedgerLinkAction(fyo)];
  }

  static getListViewSettings(): ListViewSettings {
    return {
      columns: [
        'name',
        {
          label: t`Status`,
          fieldname: 'status',
          fieldtype: 'Select',
          render(doc) {
            const status = getDocStatus(doc);
            const color = statusColor[status] ?? 'gray';
            const label = getStatusText(status);

            return {
              template: `<Badge class="text-xs" color="${color}">${label}</Badge>`,
            };
          },
        },
        'date',
        'assetAccount',
        'amount',
      ],
    };
  }
}
