/**
 * Reusable admin password gate.
 *
 * Gated actions are confirmed one at a time: a successful entry authorizes only
 * that single action. There is deliberately no unlocked "admin session" that
 * stays open, so every gated action re-prompts.
 */
import { t } from 'fyo';
import AdminPasswordModal from 'src/components/AdminPasswordModal.vue';
import { fyo } from 'src/initFyo';
import { App, createApp, h } from 'vue';
import { isAdminPasswordSet } from './adminPassword';
import type { AdminPasswordMode } from './types';

/**
 * Reports that Section 2.2 and the Section 6 note place under the
 * Admin/Manager role. Keyed by the class name used in `reports/index.ts`,
 * which is also the `/report/:reportClassName` route param.
 */
export const adminOnlyReports: ReadonlySet<string> = new Set([
  'ProfitAndLoss',
  'BalanceSheet',
  'InvoiceWiseProfit',
  'SalesPurchaseSummary',
]);

export function isAdminOnlyReport(reportClassName: unknown): boolean {
  return (
    typeof reportClassName === 'string' && adminOnlyReports.has(reportClassName)
  );
}

/**
 * Mounts a detached component, applying the same globals (`t`, `fyo`) that
 * `renderer.ts` mixes into the main app. A separately created app does not
 * inherit them.
 */
function mountDetached(app: App<Element>) {
  app.mixin({
    computed: {
      fyo() {
        return fyo;
      },
    },
    methods: {
      t: fyo.t,
      T: fyo.T,
    },
  });

  const fragment = document.createDocumentFragment();
  // @ts-ignore
  app.mount(fragment);
  document.body.append(fragment);
}

function showAdminPasswordModal(options: {
  mode: AdminPasswordMode;
  title: string;
  detail: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const app: App<Element> = createApp({
      render() {
        return h(AdminPasswordModal, {
          ...options,
          resolve: (success: boolean) => {
            resolve(success);
            // Let the close transition finish before tearing the app down.
            setTimeout(() => app.unmount(), 300);
          },
        });
      },
    });

    mountDetached(app);
  });
}

/**
 * Gate a single action behind the admin password.
 *
 * Resolves `true` only if the correct password was entered. If this company
 * has no admin password yet (demo companies, or ones created before this
 * feature), the user is asked to set one, which then authorizes the action.
 */
export async function requireAdminPassword(
  options: { title?: string; detail?: string } = {}
): Promise<boolean> {
  if (!isAdminPasswordSet()) {
    return await showAdminPasswordModal({
      mode: 'create',
      title: options.title ?? t`Set Admin Password`,
      detail:
        options.detail ??
        t`This company has no admin password yet. Set one to continue.`,
    });
  }

  return await showAdminPasswordModal({
    mode: 'verify',
    title: options.title ?? t`Admin Password Required`,
    detail: options.detail ?? '',
  });
}

/**
 * Set the admin password, or change it by first confirming the current one.
 */
export async function promptSetAdminPassword(): Promise<boolean> {
  if (!isAdminPasswordSet()) {
    return await showAdminPasswordModal({
      mode: 'create',
      title: t`Set Admin Password`,
      detail: t`This password will be required for admin-only actions and reports.`,
    });
  }

  return await showAdminPasswordModal({
    mode: 'change',
    title: t`Change Admin Password`,
    detail: t`Enter the current admin password to set a new one.`,
  });
}
