// Mga label na pang-display (dapat tugma sa backend config/businessTypes.js)
export const BUSINESS_TYPES = [
  { key: "BIGASAN", label: "Bigasan", icon: "bi-basket" },
  { key: "SARI_SARI", label: "Sari-Sari Store", icon: "bi-shop-window" },
  { key: "GENERAL_MERCHANDISE", label: "General Merchandise", icon: "bi-bag" },
  { key: "MINI_GROCERY", label: "Mini Grocery", icon: "bi-cart3" },
  { key: "OTHER_RETAIL", label: "Iba pang Retail", icon: "bi-shop" },
];
export const businessTypeLabel = (k) => BUSINESS_TYPES.find((b) => b.key === k)?.label || k;

export const FEATURE_LABELS = {
  unitConversion: "Unit conversion (sako ↔ kg, case ↔ piraso)",
  fractionalQuantity: "Fractional na dami (hal. 0.25 kg)",
  riceCatalog: "Rice catalog (variety ng bigas, filters sa POS)",
  wholesalePricing: "Wholesale / bulk na presyo",
  barcodeScanning: "Barcode scanning",
  productVariants: "Product variants (size, kulay)",
  customerCredit: "Utang ng customer (credit)",
  expiryTracking: "Expiry / batch tracking",
};

export const PAYMENT_LABELS = { CASH: "Cash", GCASH: "GCash", BANK_TRANSFER: "Bank Transfer", CARD: "Card", CREDIT: "Utang (Credit)", OTHER: "Iba pa" };
export const ROLE_LABELS = { SUPER_ADMIN: "Super Admin", ADMIN: "Admin", CASHIER: "Cashier" };

// Status ng PO / Goods Receipt / Supplier Return
export const DOC_STATUS_BADGE = {
  DRAFT: "text-bg-secondary", ORDERED: "text-bg-primary", PARTIAL: "text-bg-warning", RECEIVED: "text-bg-success",
  POSTED: "text-bg-success", CLOSED: "text-bg-dark", CANCELLED: "text-bg-light border text-muted",
};

// Benta
export const SALE_STATUS = {
  COMPLETED: ["Completed", "text-bg-success"],
  PARTIALLY_REFUNDED: ["May refund", "text-bg-warning"],
  REFUNDED: ["Refunded", "text-bg-secondary"],
  VOIDED: ["Voided", "text-bg-danger"],
};
export const CASH_MOVEMENT_LABELS = { CASH_IN: "Cash In", CASH_OUT: "Cash Out / Remit", PAYOUT: "Payout (gastos)", EXPENSE: "Expense", EXPENSE_VOID: "Void ng expense", EMPLOYEE_OUT: "Sahod / bale (labas)", EMPLOYEE_IN: "Sahod / bale (pasok)" };
export const LEDGER_LABELS = { CHARGE: "Utang (benta)", PAYMENT: "Bayad", REFUND: "Refund / void", ADJUSTMENT: "Adjustment" };
export const EXPENSE_METHODS = ["CASH", "GCASH", "BANK_TRANSFER", "CARD", "OTHER"];
