<template>
  <Teleport to="body">
    <Transition>
      <div v-if="open" class="backdrop z-20 flex justify-center items-center">
        <div
          class="
            bg-white
            dark:bg-gray-850
            border
            dark:border-gray-800
            rounded-lg
            text-gray-900
            dark:text-gray-25
            p-4
            shadow-2xl
            w-dialog
            flex flex-col
            gap-4
            inner
          "
        >
          <div class="flex justify-between items-center">
            <h1 class="font-semibold">{{ title }}</h1>
            <FeatherIcon name="lock" class="w-5 h-5 text-gray-600" />
          </div>

          <p v-if="detail" class="text-base">{{ detail }}</p>

          <div class="flex flex-col gap-3">
            <div v-for="field of fields" :key="field.key">
              <div class="text-gray-600 dark:text-gray-500 text-sm mb-1">
                {{ field.label }}
              </div>
              <input
                :ref="field.key"
                v-model="values[field.key]"
                type="password"
                spellcheck="false"
                autocomplete="off"
                :placeholder="field.label"
                :class="inputClasses"
                @keydown.enter.prevent="submit"
              />
            </div>
          </div>

          <p v-if="error" class="text-base text-red-600 dark:text-red-400">
            {{ error }}
          </p>

          <div class="flex justify-end gap-4 mt-2">
            <Button style="min-width: 5rem" @click="cancel">
              {{ t`Cancel` }}
            </Button>
            <Button
              type="primary"
              style="min-width: 5rem"
              :disabled="busy"
              @click="submit"
            >
              {{ submitLabel }}
            </Button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
<script lang="ts">
import { setAdminPassword, verifyAdminPassword } from 'src/utils/adminPassword';
import { validateNewPassword } from 'src/utils/passwordHash';
import type { AdminPasswordMode } from 'src/utils/types';
import { defineComponent, nextTick, PropType } from 'vue';
import Button from './Button.vue';
import FeatherIcon from './FeatherIcon.vue';

type FieldKey = 'current' | 'next' | 'confirm';

export default defineComponent({
  name: 'AdminPasswordModal',
  components: { Button, FeatherIcon },
  props: {
    mode: {
      type: String as PropType<AdminPasswordMode>,
      default: 'verify',
    },
    title: { type: String, required: true },
    detail: { type: String, default: '' },
    resolve: {
      type: Function as PropType<(success: boolean) => void>,
      required: true,
    },
  },
  data() {
    return {
      open: false,
      busy: false,
      error: '',
      values: { current: '', next: '', confirm: '' },
    } as {
      open: boolean;
      busy: boolean;
      error: string;
      values: Record<FieldKey, string>;
    };
  },
  computed: {
    fields(): { key: FieldKey; label: string }[] {
      if (this.mode === 'verify') {
        return [{ key: 'current', label: this.t`Admin Password` }];
      }

      const fields: { key: FieldKey; label: string }[] = [];
      if (this.mode === 'change') {
        fields.push({ key: 'current', label: this.t`Current Password` });
      }

      fields.push({ key: 'next', label: this.t`New Password` });
      fields.push({ key: 'confirm', label: this.t`Confirm New Password` });
      return fields;
    },
    submitLabel(): string {
      if (this.mode === 'verify') {
        return this.t`Confirm`;
      }

      return this.t`Save`;
    },
    inputClasses(): string {
      return [
        'text-base',
        'focus:outline-none',
        'w-full',
        'placeholder-gray-500',
        'px-3 py-2',
        'text-gray-900 dark:text-gray-100',
        'rounded',
        'border border-gray-200 dark:border-gray-800',
        'bg-gray-25 dark:bg-gray-875',
      ].join(' ');
    },
  },
  watch: {
    open(value: boolean) {
      if (value) {
        document.addEventListener('keydown', this.handleEscape);
      } else {
        document.removeEventListener('keydown', this.handleEscape);
      }
    },
  },
  async mounted() {
    await nextTick(() => {
      this.open = true;
    });

    await nextTick();
    this.focusFirst();
  },
  unmounted() {
    document.removeEventListener('keydown', this.handleEscape);
  },
  methods: {
    focusFirst() {
      const key = this.fields[0]?.key;
      if (!key) {
        return;
      }

      const ref = this.$refs[key];
      const input = Array.isArray(ref) ? ref[0] : ref;
      if (input instanceof HTMLInputElement) {
        input.focus();
      }
    },
    handleEscape(event: KeyboardEvent) {
      if (event.code !== 'Escape') {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      this.cancel();
    },
    close(success: boolean) {
      this.open = false;
      this.values = { current: '', next: '', confirm: '' };
      this.resolve(success);
    },
    cancel() {
      this.close(false);
    },
    async submit() {
      if (this.busy) {
        return;
      }

      this.busy = true;
      this.error = '';

      try {
        const ok = await this.runMode();
        if (ok) {
          this.close(true);
        }
      } finally {
        this.busy = false;
      }
    },
    async runMode(): Promise<boolean> {
      const { current, next, confirm } = this.values;

      if (this.mode === 'verify') {
        const isValid = await verifyAdminPassword(current);
        if (!isValid) {
          this.error = this.t`Incorrect password.`;
          return false;
        }

        return true;
      }

      if (this.mode === 'change') {
        const isValid = await verifyAdminPassword(current);
        if (!isValid) {
          this.error = this.t`Current password is incorrect.`;
          return false;
        }
      }

      const message = validateNewPassword(next, confirm);
      if (message) {
        this.error = message;
        return false;
      }

      await setAdminPassword(next);
      return true;
    },
  },
});
</script>
<style scoped>
.v-enter-active,
.v-leave-active {
  transition: all 100ms ease-out;
}

.inner {
  transition: all 150ms ease-out;
}

.v-enter-from,
.v-leave-to {
  opacity: 0;
}

.v-enter-from .inner,
.v-leave-to .inner {
  transform: translateY(-50px);
}

.v-enter-to .inner,
.v-leave-from .inner {
  transform: translateY(0px);
}
</style>
