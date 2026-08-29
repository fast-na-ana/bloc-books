<template>
  <div>
    <SectionHeader>
      <template #title>{{ t`Reminders` }}</template>
      <template #action>
        <span class="text-base text-gray-600 dark:text-gray-500">
          {{ t`${String(reminders.length)} pending` }}
        </span>
      </template>
    </SectionHeader>

    <p
      v-if="!reminders.length"
      class="mt-4 text-base text-gray-600 dark:text-gray-500"
    >
      {{ t`Nothing needs chasing right now.` }}
    </p>

    <div v-else class="mt-4 flex flex-col gap-2">
      <div
        v-for="reminder of reminders"
        :key="reminder.key"
        class="flex items-baseline justify-between cursor-pointer"
        @click="routeTo(reminder.route)"
      >
        <p class="text-base text-gray-900 dark:text-gray-300 truncate">
          {{ reminder.label }}
        </p>
        <p
          class="text-base flex-shrink-0 ps-4"
          :class="
            reminder.isOverdue
              ? 'text-red-600 dark:text-red-400 font-semibold'
              : 'text-gray-600 dark:text-gray-500'
          "
        >
          {{ reminder.detail }}
        </p>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { ModelNameEnum } from 'models/types';
import { fyo } from 'src/initFyo';
import { routeTo } from 'src/utils/ui';
import { defineComponent } from 'vue';
import SectionHeader from './SectionHeader.vue';

interface Reminder {
  key: string;
  label: string;
  detail: string;
  route: string;
  isOverdue: boolean;
}

const MAX_SHOWN = 8;

/**
 * Requirements section 4: surfaces payments that are due or overdue and
 * promises whose follow up date has arrived. Both are read from data already
 * recorded elsewhere, so there is no separate reminder store to keep in sync.
 */
export default defineComponent({
  name: 'Reminders',
  components: { SectionHeader },
  data() {
    return { reminders: [] as Reminder[] };
  },
  async mounted() {
    await this.setReminders();
    fyo.doc.observer.on(`sync:${ModelNameEnum.SalesInvoice}`, () =>
      this.setReminders()
    );
    fyo.doc.observer.on(`sync:${ModelNameEnum.PaymentPromise}`, () =>
      this.setReminders()
    );
  },
  methods: {
    routeTo,
    startOfToday(): Date {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return today;
    },
    plural(count: number, unit: string): string {
      return count === 1 ? `1 ${unit}` : `${count} ${unit}s`;
    },
    daysFromToday(value: string): number {
      const date = new Date(value);
      date.setHours(0, 0, 0, 0);
      return Math.round(
        (date.valueOf() - this.startOfToday().valueOf()) / 86400000
      );
    },
    async setReminders(): Promise<void> {
      const reminders: Reminder[] = [];

      const invoices = (await fyo.db.getAllRaw(ModelNameEnum.SalesInvoice, {
        fields: ['name', 'party', 'dueDate', 'outstandingAmount'],
        filters: { submitted: true, cancelled: false },
      })) as {
        name: string;
        party: string;
        dueDate: string | null;
        outstandingAmount: string;
      }[];

      for (const invoice of invoices) {
        if (!invoice.dueDate) {
          continue;
        }

        if (fyo.pesa(invoice.outstandingAmount).isZero()) {
          continue;
        }

        const days = this.daysFromToday(invoice.dueDate);
        if (days > 7) {
          continue;
        }

        reminders.push({
          key: `invoice-${invoice.name}`,
          label: fyo.t`${invoice.party} owes ${fyo.format(
            fyo.pesa(invoice.outstandingAmount),
            'Currency'
          )}`,
          detail:
            days < 0
              ? fyo.t`${this.plural(-days, 'day')} overdue`
              : days === 0
              ? fyo.t`due today`
              : fyo.t`due in ${this.plural(days, 'day')}`,
          route: `/edit/SalesInvoice/${invoice.name}`,
          isOverdue: days < 0,
        });
      }

      const promises = (await fyo.db.getAllRaw(ModelNameEnum.PaymentPromise, {
        fields: ['name', 'party', 'followUpDate', 'note'],
        filters: { settled: false },
      })) as {
        name: string;
        party: string;
        followUpDate: string | null;
        note: string;
      }[];

      for (const promise of promises) {
        if (!promise.followUpDate) {
          continue;
        }

        const days = this.daysFromToday(promise.followUpDate);
        if (days > 7) {
          continue;
        }

        reminders.push({
          key: `promise-${promise.name}`,
          label: fyo.t`${promise.party}: ${promise.note}`,
          detail:
            days < 0
              ? fyo.t`follow up ${this.plural(-days, 'day')} ago`
              : days === 0
              ? fyo.t`follow up today`
              : fyo.t`follow up in ${this.plural(days, 'day')}`,
          route: `/edit/PaymentPromise/${promise.name}`,
          isOverdue: days <= 0,
        });
      }

      if (fyo.singles.AccountingSettings?.enableInventory) {
        const lowStock = await fyo.db.getLowStockItems();
        for (const { item, quantity, reorderLevel } of lowStock) {
          reminders.push({
            key: `stock-${item}`,
            label: fyo.t`${item} is low on stock`,
            detail: fyo.t`${String(quantity)} left of ${String(reorderLevel)}`,
            route: `/edit/Item/${item}`,
            isOverdue: true,
          });
        }
      }

      reminders.sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue));
      this.reminders = reminders.slice(0, MAX_SHOWN);
    },
  },
});
</script>
