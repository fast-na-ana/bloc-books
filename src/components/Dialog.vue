<template>
  <Teleport to="body">
    <Transition>
      <!-- Backdrop -->
      <div
        v-if="open"
        ref="dialogRoot"
        class="backdrop z-20 flex justify-center items-center"
      >
        <!-- Dialog -->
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
            <FeatherIcon
              :name="config.iconName"
              class="w-6 h-6"
              :class="config.iconColor"
            />
          </div>

          <template v-if="detail">
            <p v-if="typeof detail === 'string'" class="text-base">
              {{ detail }}
            </p>

            <div v-else v-for="d of detail">
              <p class="text-base">{{ d }}</p>
            </div>
          </template>
          <div class="flex justify-end gap-4 mt-4">
            <Button
              v-for="(b, index) of buttons"
              :ref="b.isPrimary ? 'primary' : 'secondary'"
              :key="b.label"
              style="min-width: 5rem"
              :type="b.isPrimary ? 'primary' : 'secondary'"
              @click="() => handleClick(index)"
            >
              {{ b.label }}
            </Button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
<script lang="ts">
import { focusPageContent } from 'src/utils/formNavigation';
import { getIconConfig } from 'src/utils/interactive';
import { DialogButton, ToastType } from 'src/utils/types';
import { defineComponent, nextTick, PropType, ref } from 'vue';
import Button from './Button.vue';
import FeatherIcon from './FeatherIcon.vue';

export default defineComponent({
  components: { Button, FeatherIcon },
  props: {
    type: { type: String as PropType<ToastType>, default: 'info' },
    title: { type: String, required: true },
    detail: {
      type: [String, Array] as PropType<string | string[]>,
      required: false,
    },
    buttons: {
      type: Array as PropType<DialogButton[]>,
      required: true,
    },
  },
  setup() {
    return {
      primary: ref<InstanceType<typeof Button>[] | null>(null),
      secondary: ref<InstanceType<typeof Button>[] | null>(null),
      dialogRoot: ref<HTMLElement | null>(null),
    };
  },
  data() {
    return { open: false, previouslyFocused: null } as {
      open: boolean;
      previouslyFocused: null | HTMLElement;
    };
  },
  computed: {
    config() {
      return getIconConfig(this.type);
    },
  },
  watch: {
    open(value) {
      if (value) {
        document.addEventListener('keydown', this.handleKeydown);
      } else {
        document.removeEventListener('keydown', this.handleKeydown);
        this.restoreFocus();
      }
    },
  },
  async mounted() {
    if (document.activeElement instanceof HTMLElement) {
      this.previouslyFocused = document.activeElement;
    }

    await nextTick(() => {
      this.open = true;
    });

    /**
     * A second tick: the first only runs the callback above, the buttons are
     * not in the DOM until the render it schedules has flushed.
     */
    await nextTick();

    this.focusButton();
  },
  unmounted() {
    document.removeEventListener('keydown', this.handleKeydown);
  },
  methods: {
    focusButton() {
      let button = this.primary?.[0];
      if (!button) {
        button = this.secondary?.[0];
      }

      if (!button) {
        return;
      }

      button.$el.focus();
    },
    /**
     * Send the keyboard back where it came from, so that confirming a save
     * from a form leaves focus in that form rather than on the body.
     *
     * The action the dialog triggered is still running when it closes, and a
     * successful save re-renders the form (replacing the route for a new
     * entry), which detaches the field that had focus. So this settles over a
     * few ticks: whenever focus is still adrift on the body it is placed on
     * the original field if it survived, and on the page container if it did
     * not. Once anything else has taken focus this leaves it alone.
     */
    async restoreFocus() {
      const el = this.previouslyFocused;
      this.previouslyFocused = null;

      for (const delay of [0, 150, 400]) {
        await new Promise((r) => setTimeout(r, delay));

        const current = document.activeElement;

        /**
         * The dialog's own button still holds focus until the leave
         * transition removes it, and the field this put focus back on may
         * still be torn down by the save's re-render. Neither counts as
         * someone else having claimed focus, so keep watching; anything else
         * is left well alone.
         */
        const isLeavingDialog =
          current instanceof Node && !!this.dialogRoot?.contains(current);
        const isWhereWePutIt = current === el;

        if (
          current &&
          current !== document.body &&
          !isLeavingDialog &&
          !isWhereWePutIt
        ) {
          return;
        }

        if (el?.isConnected) {
          el.focus();
        } else {
          focusPageContent();
        }
      }
    },
    handleKeydown(event: KeyboardEvent) {
      /**
       * The dialog is mounted as its own Vue app (see `showDialog`) so it has
       * no access to the injected `Shortcuts` instance. A document listener
       * added only while the dialog is open gives the same scoping: it cannot
       * leak into the page underneath, and `stopPropagation` keeps the key
       * away from the global `useKeys` listener on `window`.
       */
      if (event.code === 'Escape') {
        return this.handleEscape(event);
      }

      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        return this.handleEnter(event);
      }
    },
    handleEscape(event: KeyboardEvent) {
      event.preventDefault();
      event.stopPropagation();

      if (this.buttons.length === 1) {
        return this.handleClick(0);
      }

      const index = this.buttons.findIndex(({ isEscape }) => isEscape);

      if (index === -1) {
        return;
      }

      return this.handleClick(index);
    },
    handleEnter(event: KeyboardEvent) {
      /**
       * `preventDefault` also suppresses the click the browser would
       * synthesize for the focused button, so the action runs once.
       */
      event.preventDefault();
      event.stopPropagation();

      const index = this.buttons.findIndex(({ isPrimary }) => isPrimary);
      return this.handleClick(index === -1 ? 0 : index);
    },
    handleClick(index: number) {
      const button = this.buttons[index];
      button.action();
      this.open = false;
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
