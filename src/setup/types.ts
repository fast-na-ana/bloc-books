export interface SetupWizardOptions {
  logo: string | null;
  companyName: string;
  country: string;
  fullname: string;
  email: string;
  bankName: string;
  currency: string;
  fiscalYearStart: string;
  fiscalYearEnd: string;
  chartOfAccounts: string;
  /**
   * Optional: the demo company and the test fixtures call `setupInstance`
   * without one. Those companies get prompted to set it on first gated action.
   */
  adminPassword?: string;
}
