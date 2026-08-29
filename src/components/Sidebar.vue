<template>
  <div
    class="
      py-2
      h-full
      flex
      justify-between
      flex-col
      bg-gray-25
      dark:bg-gray-900
      relative
    "
    :class="{
      'window-drag': platform !== 'Windows',
    }"
  >
    <div>
      <!-- Company name -->
      <div
        class="px-4 flex flex-row items-center justify-between mb-4"
        :class="
          platform === 'Mac' && languageDirection === 'ltr' ? 'mt-10' : 'mt-2'
        "
      >
        <h6
          data-testid="company-name"
          class="
            font-semibold
            dark:text-gray-200
            whitespace-nowrap
            overflow-auto
            no-scrollbar
            select-none
          "
        >
          {{ companyName }}
        </h6>
      </div>

      <!-- Sidebar Items -->
      <div
        ref="nav"
        class="focus:outline-none"
        tabindex="0"
        role="tree"
        :aria-label="t`Sidebar navigation`"
        @focus="onNavFocus"
        @blur="onNavBlur"
        @keydown="onNavKeydown"
      >
        <div v-for="(group, groupIdx) in groups" :key="group.label">
          <div
            class="
              px-4
              flex
              items-center
              cursor-pointer
              hover:bg-gray-100
              dark:hover:bg-gray-875
              h-10
            "
            :class="[
              isGroupActive(group) && !group.items
                ? 'bg-gray-100 dark:bg-gray-875 border-s-4 border-gray-800 dark:border-gray-100'
                : '',
              isGroupHighlighted(groupIdx) ? highlightClasses : '',
            ]"
            @click="routeToSidebarItem(group)"
          >
            <Icon
              class="flex-shrink-0"
              :name="group.icon"
              :size="group.iconSize || '18'"
              :height="group.iconHeight ?? 0"
              :active="!!isGroupActive(group)"
              :darkMode="darkMode"
              :class="isGroupActive(group) && !group.items ? '-ms-1' : ''"
            />
            <div
              class="ms-2 text-lg text-gray-700"
              :class="
                isGroupActive(group) && !group.items
                  ? 'text-gray-900 dark:text-gray-25'
                  : 'dark:text-gray-300'
              "
            >
              {{ group.label }}
            </div>
          </div>

          <!-- Expanded Group -->
          <div v-if="group.items && isGroupExpanded(group, groupIdx)">
            <div
              v-for="(item, itemIdx) in group.items"
              :key="item.label"
              class="
                text-base
                h-10
                ps-10
                cursor-pointer
                flex
                items-center
                hover:bg-gray-100
                dark:hover:bg-gray-875
              "
              :class="[
                isItemActive(item)
                  ? 'bg-gray-100 dark:bg-gray-875 text-gray-900 dark:text-gray-100 border-s-4 border-gray-800 dark:border-gray-100'
                  : 'text-gray-700 dark:text-gray-400',
                isItemHighlighted(groupIdx, itemIdx) ? highlightClasses : '',
              ]"
              @click="routeToSidebarItem(item)"
            >
              <p :style="isItemActive(item) ? 'margin-left: -4px' : ''">
                {{ item.label }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Report Issue and DB Switcher -->
    <div class="window-no-drag flex flex-col gap-2 py-2 px-4">
      <button
        class="
          flex
          text-sm text-gray-600
          dark:text-gray-500
          hover:text-gray-800
          dark:hover:text-gray-400
          gap-1
          items-center
        "
        @click="openDocumentation"
      >
        <feather-icon name="help-circle" class="h-4 w-4 flex-shrink-0" />
        <p>
          {{ t`Help` }}
        </p>
      </button>

      <button
        class="
          flex
          text-sm text-gray-600
          dark:text-gray-500
          hover:text-gray-800
          dark:hover:text-gray-400
          gap-1
          items-center
        "
        @click="viewShortcuts = true"
      >
        <feather-icon name="command" class="h-4 w-4 flex-shrink-0" />
        <p>{{ t`Shortcuts` }}</p>
      </button>

      <button
        data-testid="change-db"
        class="
          flex
          text-sm text-gray-600
          dark:text-gray-500
          hover:text-gray-800
          dark:hover:text-gray-400
          gap-1
          items-center
        "
        @click="$emit('change-db-file')"
      >
        <feather-icon name="database" class="h-4 w-4 flex-shrink-0" />
        <p>{{ t`Change DB` }}</p>
      </button>

      <button
        class="
          flex
          text-sm text-gray-600
          dark:text-gray-500
          hover:text-gray-800
          dark:hover:text-gray-400
          gap-1
          items-center
        "
        @click="backupDatabase"
      >
        <feather-icon name="download" class="h-4 w-4 flex-shrink-0" />
        <p>{{ t`Backup` }}</p>
      </button>

      <button
        class="
          flex
          text-sm text-gray-600
          dark:text-gray-500
          hover:text-gray-800
          dark:hover:text-gray-400
          gap-1
          items-center
        "
        @click="() => reportIssue()"
      >
        <feather-icon name="flag" class="h-4 w-4 flex-shrink-0" />
        <p>
          {{ t`Report Issue` }}
        </p>
      </button>

      <p
        v-if="showDevMode"
        class="text-xs text-gray-500 select-none cursor-pointer"
        @click="showDevMode = false"
        title="Open dev tools with Ctrl+Shift+I"
      >
        dev mode
      </p>
    </div>

    <!-- Hide Sidebar Button -->
    <button
      class="
        absolute
        bottom-0
        end-0
        text-gray-600
        dark:text-gray-500
        hover:bg-gray-100
        dark:hover:bg-gray-875
        rounded
        p-1
        m-4
        rtl-rotate-180
      "
      @click="() => toggleSidebar()"
    >
      <feather-icon name="chevrons-left" class="w-4 h-4" />
    </button>

    <Modal :open-modal="viewShortcuts" @closemodal="viewShortcuts = false">
      <ShortcutsHelper class="w-form" />
    </Modal>
  </div>
</template>
<script lang="ts">
import { reportIssue } from 'src/errorHandling';
import { backupDatabase } from 'src/utils/backup';
import { fyo } from 'src/initFyo';
import { languageDirectionKey, shortcutsKey } from 'src/utils/injectionKeys';
import { docsPathRef } from 'src/utils/refs';
import { getSidebarConfig } from 'src/utils/sidebarConfig';
import { SidebarConfig, SidebarItem, SidebarRoot } from 'src/utils/types';
import { focusPageContent } from 'src/utils/formNavigation';
import { routeTo, toggleSidebar } from 'src/utils/ui';
import { defineComponent, inject, nextTick } from 'vue';
import router from '../router';
import Icon from './Icon.vue';
import Modal from './Modal.vue';
import ShortcutsHelper from './ShortcutsHelper.vue';

const COMPONENT_NAME = 'Sidebar';

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export default defineComponent({
  components: {
    Icon,
    Modal,
    ShortcutsHelper,
  },
  props: {
    darkMode: { type: Boolean, default: false },
  },
  emits: ['change-db-file', 'toggle-darkmode'],
  setup() {
    return {
      languageDirection: inject(languageDirectionKey),
      shortcuts: inject(shortcutsKey),
    };
  },
  data() {
    return {
      companyName: '',
      groups: [],
      viewShortcuts: false,
      activeGroup: null,
      showDevMode: false,
      hasKeyboardFocus: false,
      highlightedGroup: 0,
      highlightedItem: 0,
      keyboardExpandedGroup: null,
    } as {
      companyName: string;
      groups: SidebarConfig;
      viewShortcuts: boolean;
      activeGroup: null | SidebarRoot;
      showDevMode: boolean;
      hasKeyboardFocus: boolean;
      highlightedGroup: number;
      highlightedItem: number;
      keyboardExpandedGroup: null | number;
    };
  },
  computed: {
    appVersion() {
      return fyo.store.appVersion;
    },
    /**
     * Deliberately a ring rather than the filled background used for the
     * active route, so the keyboard position stays legible even when it is
     * sitting on the item that is already open.
     */
    highlightClasses(): string {
      return 'ring-2 ring-inset ring-blue-500 dark:ring-blue-400';
    },
    expandedItems(): SidebarItem[] {
      if (this.keyboardExpandedGroup === null) {
        return [];
      }

      return this.groups[this.keyboardExpandedGroup]?.items ?? [];
    },
  },
  async mounted() {
    const { companyName } = await fyo.doc.getDoc('AccountingSettings');
    this.companyName = companyName as string;
    this.groups = await getSidebarConfig();

    this.setActiveGroup();
    router.afterEach(() => {
      this.setActiveGroup();
    });

    this.shortcuts?.shift.set(COMPONENT_NAME, ['KeyH'], () => {
      if (document.body === document.activeElement) {
        this.toggleSidebar();
      }
    });
    this.shortcuts?.set(COMPONENT_NAME, ['F1'], () => this.openDocumentation());

    this.showDevMode = this.fyo.store.isDevelopment;
  },
  unmounted() {
    this.shortcuts?.delete(COMPONENT_NAME);
  },
  methods: {
    backupDatabase,
    routeTo,
    reportIssue,
    toggleSidebar,
    openDocumentation() {
      ipc.openLink('https://docs.frappe.io/' + docsPathRef.value);
    },
    setActiveGroup() {
      const { fullPath } = this.$router.currentRoute.value;
      const fallBackGroup = this.activeGroup;
      this.activeGroup =
        this.groups.find((g) => {
          if (fullPath.startsWith(g.route) && g.route !== '/') {
            return true;
          }

          if (g.route === fullPath) {
            return true;
          }

          if (g.items) {
            let activeItem = g.items.filter(
              ({ route }) => route === fullPath || fullPath.startsWith(route)
            );

            if (activeItem.length) {
              return true;
            }
          }
        }) ??
        fallBackGroup ??
        this.groups[0];
    },
    isItemActive(item: SidebarItem) {
      const { path: currentRoute, params } = this.$route;
      const routeMatch = currentRoute === item.route;

      const schemaNameMatch =
        item.schemaName && params.schemaName === item.schemaName;

      const isMatch = routeMatch || schemaNameMatch;
      if (params.name && item.schemaName && !isMatch) {
        return currentRoute.includes(`${item.schemaName}/${params.name}`);
      }

      return isMatch;
    },
    isGroupActive(group: SidebarRoot) {
      return this.activeGroup && group.label === this.activeGroup.label;
    },
    /**
     * A group shows its sub items when it is the one the route is in, or
     * when the keyboard has expanded it while browsing elsewhere.
     */
    isGroupExpanded(group: SidebarRoot, groupIdx: number) {
      return !!this.isGroupActive(group) || this.keyboardExpandedGroup === groupIdx;
    },
    isGroupHighlighted(groupIdx: number) {
      return (
        this.hasKeyboardFocus &&
        this.keyboardExpandedGroup === null &&
        this.highlightedGroup === groupIdx
      );
    },
    isItemHighlighted(groupIdx: number, itemIdx: number) {
      return (
        this.hasKeyboardFocus &&
        this.keyboardExpandedGroup === groupIdx &&
        this.highlightedItem === itemIdx
      );
    },
    onNavFocus() {
      this.hasKeyboardFocus = true;

      /**
       * Resume from the section the route is already in, so tabbing in lands
       * somewhere meaningful rather than always at the top.
       */
      const activeIdx = this.groups.findIndex((g) => this.isGroupActive(g));
      if (activeIdx !== -1) {
        this.highlightedGroup = activeIdx;
      }

      if (this.highlightedGroup >= this.groups.length) {
        this.highlightedGroup = 0;
      }
    },
    onNavBlur() {
      this.hasKeyboardFocus = false;
      this.keyboardExpandedGroup = null;
    },
    onNavKeydown(e: KeyboardEvent) {
      const handlers: Record<string, () => void | Promise<void>> = {
        ArrowDown: () => this.moveHighlight(1),
        ArrowUp: () => this.moveHighlight(-1),
        Enter: () => this.activateHighlighted(),
        NumpadEnter: () => this.activateHighlighted(),
        Escape: () => this.collapseExpandedGroup(),
      };

      const handler = handlers[e.code];
      if (!handler) {
        return;
      }

      /**
       * Escape outside an expanded section is left to whatever else is
       * listening for it (an open Quick Edit, a modal).
       */
      if (e.code === 'Escape' && this.keyboardExpandedGroup === null) {
        return;
      }

      e.preventDefault();

      /**
       * Keep these keys away from the global `useKeys` listener so sidebar
       * navigation does not also fire page level shortcuts.
       */
      e.stopPropagation();

      void handler();
    },
    /**
     * Stops at the ends rather than wrapping, matching the AutoComplete
     * dropdown, which is the only other arrow-navigable list in the app.
     */
    moveHighlight(delta: number) {
      if (this.keyboardExpandedGroup === null) {
        const last = this.groups.length - 1;
        this.highlightedGroup = clamp(this.highlightedGroup + delta, 0, last);
        return;
      }

      const last = this.expandedItems.length - 1;
      this.highlightedItem = clamp(this.highlightedItem + delta, 0, last);
    },
    async activateHighlighted() {
      if (this.keyboardExpandedGroup !== null) {
        const item = this.expandedItems[this.highlightedItem];
        if (!item) {
          return;
        }

        this.routeToSidebarItem(item);
        await this.leaveSidebar();
        return;
      }

      const group = this.groups[this.highlightedGroup];
      if (!group) {
        return;
      }

      if (group.items?.length) {
        this.keyboardExpandedGroup = this.highlightedGroup;
        this.highlightedItem = Math.max(
          group.items.findIndex((i) => this.isItemActive(i)),
          0
        );
        return;
      }

      this.routeToSidebarItem(group);
      await this.leaveSidebar();
    },
    collapseExpandedGroup() {
      this.keyboardExpandedGroup = null;
    },
    /**
     * Hand the keyboard over to the page that was just opened so entry can
     * carry on without reaching for the mouse.
     */
    async leaveSidebar() {
      await nextTick();
      this.keyboardExpandedGroup = null;
      focusPageContent();
    },
    routeToSidebarItem(item: SidebarItem | SidebarRoot) {
      routeTo(this.getPath(item));
    },
    getPath(item: SidebarItem | SidebarRoot) {
      const { route: path, filters } = item;
      if (!filters) {
        return path;
      }

      return { path, query: { filters: JSON.stringify(filters) } };
    },
  },
});
</script>
