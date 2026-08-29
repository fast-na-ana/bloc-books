import { Doc } from 'fyo/model/doc';
import { DefaultMap, ListViewSettings } from 'fyo/model/types';

/**
 * A note of a payment promised by a customer or supplier (requirements
 * section 8). Deliberately just a dated log entry with an optional follow up
 * date, not a task system: it records what was said and when to chase it.
 */
export class PaymentPromise extends Doc {
  party?: string;
  date?: Date;
  followUpDate?: Date;
  settled?: boolean;
  note?: string;

  /**
   * Outstanding once the follow up date has passed and nobody has marked it
   * settled.
   */
  get isDue(): boolean {
    if (this.settled || !this.followUpDate) {
      return false;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(this.followUpDate);
    due.setHours(0, 0, 0, 0);

    return due.valueOf() <= today.valueOf();
  }

  static defaults: DefaultMap = {
    date: () => new Date(),
  };

  static getListViewSettings(): ListViewSettings {
    return {
      columns: ['party', 'date', 'followUpDate', 'settled', 'note'],
    };
  }
}
