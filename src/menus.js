// ============================================================================
// Mga menu ng sidebar — isang lugar para sa display at route guard.
//   perm:    permission code (galing sa backend permissions.js) na kailangan
//   feature: feature toggle sa Settings na kailangang naka-ON
//   cashierSetting: setting na kailangang naka-ON para makita ng CASHIER
//   soon:    para sa susunod na phase (naka-disable, may label na "Soon")
// ============================================================================

export const MAIN_MENUS = [
  { key: "dashboard", path: "/dashboard", icon: "bi-speedometer2", label: "Dashboard" },
  { key: "pos", path: "/pos", icon: "bi-cart-check", label: "POS", perm: "sales.create" },
  { key: "sales", path: "/sales", icon: "bi-receipt-cutoff", label: "Sales Record", perm: "sales.read_own" },
  { key: "shift", path: "/shift", icon: "bi-cash-coin", label: "Cash Shift", perm: "cash.session.own" },
  { key: "cashCount", path: "/cash-count", icon: "bi-calculator", label: "Cash Count", perm: "cash.session.own" },
  { key: "customers", path: "/customers", icon: "bi-person-lines-fill", label: "Customers / Utang", perm: "customers.read" },
  { key: "products", path: "/products", icon: "bi-tags", label: "Products & Pricing", perm: "products.manage" },
  { key: "inventory", path: "/inventory", icon: "bi-box-seam", label: "Inventory", perm: "inventory.adjust" },
  { key: "stockCounts", path: "/stock-counts", icon: "bi-clipboard-check", label: "Stock Count", perm: "inventory.count" },
  { key: "transfers", path: "/transfers", icon: "bi-arrow-left-right", label: "Transfers", perm: "inventory.transfer" },
  { key: "purchases", path: "/purchasing", icon: "bi-bag-check", label: "Purchasing", perm: "purchases.manage" },
  { key: "expenses", path: "/expenses", icon: "bi-wallet2", label: "Expenses", perm: "expenses.record", cashierSetting: "cashierExpenses" },
  { key: "reports", path: "/reports", icon: "bi-bar-chart-line", label: "Reports", perm: "reports.operational.read" },
];

export const STAFF_MENUS = [
  { key: "attendance", path: "/attendance", icon: "bi-person-check", label: "Attendance", perm: "attendance.mark", cashierSetting: "cashierAttendance" },
  { key: "employees", path: "/employees", icon: "bi-people", label: "Employees", perm: "employees.manage" },
  { key: "salary", path: "/salary", icon: "bi-table", label: "Salary Table", perm: "employees.manage" },
  { key: "loans", path: "/loans", icon: "bi-cash-stack", label: "Loans & Advances", perm: "employees.manage" },
];

export const ADMIN_MENUS = [
  { key: "branches", path: "/branches", icon: "bi-shop", label: "Branches", perm: "branches.manage" },
  { key: "users", path: "/users", icon: "bi-person-gear", label: "Manage Users", perm: "users.manage" },
  { key: "settings", path: "/settings", icon: "bi-gear", label: "Settings", perm: "settings.manage" },
  { key: "audit", path: "/audit-logs", icon: "bi-journal-text", label: "Audit Log", perm: "audit.read" },
  { key: "backup", path: "/backup", icon: "bi-cloud-download", label: "Data Backup", perm: "backup.download" },
  { key: "billing", path: "/billing", icon: "bi-credit-card", label: "Billing", perm: "billing.manage" },
];

export const ALL_MENUS = [...MAIN_MENUS, ...STAFF_MENUS, ...ADMIN_MENUS];
export const menuForRoute = (path, key) => ALL_MENUS.find((m) => m.path === path) || ALL_MENUS.find((m) => m.key === key);
