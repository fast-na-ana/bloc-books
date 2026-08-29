<template>
  <div>
    <SectionHeader>
      <template #title>{{ t`Cash in Hand` }}</template>
    </SectionHeader>
    <div class="mt-4 flex items-baseline gap-3">
      <p
        class="text-2xl font-semibold"
        :class="
          isNegative
            ? 'text-red-600 dark:text-red-400'
            : 'text-gray-900 dark:text-gray-100'
        "
      >
        {{ formattedBalance }}
      </p>
      <p class="text-base text-gray-600 dark:text-gray-500">
        {{ t`across ${accountCount} cash account(s)` }}
      </p>
    </div>

    <div class="mt-3 flex items-baseline gap-3">
      <p class="text-base text-gray-600 dark:text-gray-500">
        {{ t`Today's sales` }}
      </p>
      <p class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ formattedTodaySales }}
      </p>
    </div>
  </div>
</template>
<script lang="ts">
import { AccountTypeEnum } from 'models/baseModels/Account/types';
import { ModelNameEnum } from 'models/types';
import { fyo } from 'src/initFyo';
import { defineComponent } from 'vue';
import SectionHeader from './SectionHeader.vue';

/**
 * Live cash balance (requirements section 5). It is read straight off the
 * ledger, so every cash sale, purchase, payment and expense moves it without
 * anything extra to maintain.
 */
export default defineComponent({
  name: 'CashInHand',
  components: { SectionHeader },
  data() {
    return { balance: 0, accountCount: 0, todaySales: 0 };
  },
  computed: {
    isNegative(): boolean {
      return this.balance < 0;
    },
    formattedBalance(): string {
      return fyo.format(fyo.pesa(this.balance), 'Currency');
    },
    formattedTodaySales(): string {
      return fyo.format(fyo.pesa(this.todaySales), 'Currency');
    },
  },
  async mounted() {
    await this.setBalance();
    fyo.doc.observer.on(`sync:${ModelNameEnum.AccountingLedgerEntry}`, () =>
      this.setBalance()
    );
    fyo.doc.observer.on(`sync:${ModelNameEnum.SalesInvoice}`, () =>
      this.setBalance()
    );
  },
  methods: {
    async setBalance(): Promise<void> {
      this.balance = await fyo.db.getCashInHand();
      this.accountCount = await fyo.db.count(ModelNameEnum.Account, {
        filters: { accountType: AccountTypeEnum.Cash, isGroup: false },
      });

      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      this.todaySales = await fyo.db.getSalesOnDate(
        start.toISOString(),
        end.toISOString()
      );
    },
  },
});
</script>
