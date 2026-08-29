import { BalanceSheet } from './BalanceSheet/BalanceSheet';
import { GeneralLedger } from './GeneralLedger/GeneralLedger';
import { InvoiceWiseProfit } from './InvoiceWiseProfit/InvoiceWiseProfit';
import { ItemWiseSales } from './ItemWiseSales/ItemWiseSales';
import { SalesPurchaseSummary } from './SalesPurchaseSummary/SalesPurchaseSummary';
import { ProfitAndLoss } from './ProfitAndLoss/ProfitAndLoss';
import { TrialBalance } from './TrialBalance/TrialBalance';
import { StockBalance } from './inventory/StockBalance';
import { StockLedger } from './inventory/StockLedger';

export const reports = {
  GeneralLedger,
  ProfitAndLoss,
  BalanceSheet,
  TrialBalance,
  ItemWiseSales,
  InvoiceWiseProfit,
  SalesPurchaseSummary,
  StockLedger,
  StockBalance,
} as const;
