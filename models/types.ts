export type InvoiceStatus =
  | 'Draft'
  | 'Saved'
  | 'Unpaid'
  | 'Overdue'
  | 'Cancelled'
  | 'Paid'
  | 'Return'
  | 'ReturnIssued'
  | 'Unpaid'
  | 'PartlyPaid';

export enum ModelNameEnum {
  Account = 'Account',
  AccountingLedgerEntry = 'AccountingLedgerEntry',
  AccountingSettings = 'AccountingSettings',
  Address = 'Address',
  Batch = 'Batch',
  BatchSeries = 'BatchSeries',
  Color = 'Color',
  Currency = 'Currency',
  GetStarted = 'GetStarted',
  Defaults = 'Defaults',
  Item = 'Item',
  ItemGroup = 'ItemGroup',
  ItemEnquiry = 'ItemEnquiry',
  UOM = 'UOM',
  UOMConversionItem = 'UOMConversionItem',
  Depreciation = 'Depreciation',
  Expense = 'Expense',
  JournalEntry = 'JournalEntry',
  JournalEntryAccount = 'JournalEntryAccount',
  Misc = 'Misc',
  NumberSeries = 'NumberSeries',
  SerialNumberSeries = 'SerialNumberSeries',
  Party = 'Party',
  LoyaltyProgram = 'LoyaltyProgram',
  LoyaltyPointEntry = 'LoyaltyPointEntry',
  CollectionRulesItems = 'CollectionRulesItems',
  CouponCode = 'CouponCode',
  AppliedCouponCodes = 'AppliedCouponCodes',
  Payment = 'Payment',
  PaymentPromise = 'PaymentPromise',
  PaymentMethod = 'PaymentMethod',
  PaymentFor = 'PaymentFor',
  PriceList = 'PriceList',
  PriceListItem = 'PriceListItem',
  PricingRule = 'PricingRule',
  PricingRuleItem = 'PricingRuleItem',
  PricingRuleDetail = 'PricingRuleDetail',
  PrintSettings = 'PrintSettings',
  PrintTemplate = 'PrintTemplate',
  PurchaseInvoice = 'PurchaseInvoice',
  PurchaseInvoiceItem = 'PurchaseInvoiceItem',
  SalesInvoice = 'SalesInvoice',
  SalesInvoiceItem = 'SalesInvoiceItem',
  SerialNumber = 'SerialNumber',
  SetupWizard = 'SetupWizard',
  Tax = 'Tax',
  TaxDetail = 'TaxDetail',
  TaxSummary = 'TaxSummary',
  PatchRun = 'PatchRun',
  SingleValue = 'SingleValue',
  InventorySettings = 'InventorySettings',
  SystemSettings = 'SystemSettings',
  StockMovement = 'StockMovement',
  StockMovementItem = 'StockMovementItem',
  StockLedgerEntry = 'StockLedgerEntry',
  Shipment = 'Shipment',
  ShipmentItem = 'ShipmentItem',
  PurchaseReceipt = 'PurchaseReceipt',
  PurchaseReceiptItem = 'PurchaseReceiptItem',
  Location = 'Location',
  CustomForm = 'CustomForm',
  CustomField = 'CustomField',
  POSSettings = 'POSSettings',
  POSProfile = 'POSProfile',
  POSOpeningShift = 'POSOpeningShift',
  POSClosingShift = 'POSClosingShift',

}

export type ModelName = keyof typeof ModelNameEnum;

export type PaymentMethodType = 'Cash' | 'Bank';
