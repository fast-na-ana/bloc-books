import { Fyo, t } from 'fyo';
import {
  Action,
  DefaultMap,
  FiltersMap,
  ListViewSettings,
} from 'fyo/model/types';
import {
  getDocStatus,
  getLedgerLinkAction,
  getNumberSeries,
  getStatusText,
  statusColor,
} from 'models/helpers';
import { Transactional } from 'models/Transactional/Transactional';
import { Money } from 'pesa';
import { AccountRootTypeEnum } from '../Account/types';
import { LedgerPosting } from '../../Transactional/LedgerPosting';

/**
 * Day to day business spending, recorded separately from purchase invoices
 * (requirements section 5). One expense is a single two sided entry: the
 * category account is debited and the account it was paid from is credited.
 */
export class Expense extends Transactional {
  date?: Date;
  expenseAccount?: string;
  paymentAccount?: string;
  amount?: Money;
  description?: string;

  async getPosting() {
    const posting: LedgerPosting = new LedgerPosting(this, this.fyo);
    const amount = this.amount as Money;

    await posting.debit(this.expenseAccount!, amount);
    await posting.credit(this.paymentAccount!, amount);

    return posting;
  }

  static defaults: DefaultMap = {
    numberSeries: (doc) => getNumberSeries(doc.schemaName, doc.fyo),
    date: () => new Date(),
  };

  static filters: FiltersMap = {
    numberSeries: () => ({ referenceType: 'Expense' }),
    expenseAccount: () => ({
      isGroup: false,
      rootType: AccountRootTypeEnum.Expense,
    }),
    paymentAccount: () => ({
      isGroup: false,
      accountType: ['in', ['Cash', 'Bank']],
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
        'expenseAccount',
        'amount',
      ],
    };
  }
}
