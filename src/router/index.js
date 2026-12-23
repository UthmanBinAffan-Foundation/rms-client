import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth.js";
import { menuForRoute } from "../menus.js";

import LoginView from "../views/auth/LoginView.vue";
import MainLayout from "../views/layouts/MainLayout.vue";
import DashboardView from "../views/admin/DashboardView.vue";

const routes = [
  { path: "/login", name: "login", component: LoginView, meta: { guest: true } },
  { path: "/register", name: "register", component: () => import("../views/auth/RegisterView.vue"), meta: { guest: true } },

  // Tenant pages — nasa loob ng MainLayout
  {
    path: "/",
    component: MainLayout,
    meta: { requiresAuth: true, tenantOnly: true },
    children: [
      { path: "", redirect: { name: "dashboard" } },
      { path: "dashboard", name: "dashboard", component: DashboardView, meta: { menu: "dashboard" } },
      { path: "setup", name: "setup", component: () => import("../views/setup/SetupWizardView.vue"), meta: { perm: "settings.manage" } },
      { path: "pos", name: "pos", component: () => import("../views/pos/PosView.vue"), meta: { menu: "pos" } },
      { path: "sales", name: "sales", component: () => import("../views/pos/SalesView.vue"), meta: { menu: "sales" } },
      { path: "shift", name: "shift", component: () => import("../views/pos/ShiftView.vue"), meta: { menu: "shift" } },
      { path: "cash-count", name: "cash-count", component: () => import("../views/pos/CashCountView.vue"), meta: { menu: "cashCount" } },
      { path: "customers", name: "customers", component: () => import("../views/customers/CustomersView.vue"), meta: { menu: "customers" } },
      // Wala nang hiwalay na page: buksan ang utang history sa Customers page
      { path: "customers/:id", redirect: (to) => ({ path: "/customers", query: { c: to.params.id, view: "utang" } }) },
      { path: "expenses", name: "expenses", component: () => import("../views/customers/ExpensesView.vue"), meta: { menu: "expenses" } },
      { path: "attendance", name: "attendance", component: () => import("../views/employees/AttendanceView.vue"), meta: { menu: "attendance" } },
      { path: "employees", name: "employees", component: () => import("../views/employees/EmployeesView.vue"), meta: { menu: "employees" } },
      { path: "employees/:id", name: "employee", component: () => import("../views/employees/EmployeeDetailView.vue"), meta: { menu: "employees" } },
      { path: "salary", name: "salary", component: () => import("../views/employees/SalaryView.vue"), meta: { menu: "salary" } },
      { path: "loans", name: "loans", component: () => import("../views/employees/LoansView.vue"), meta: { menu: "loans" } },
      { path: "reports", name: "reports", component: () => import("../views/reports/ReportsView.vue"), meta: { menu: "reports" } },
      { path: "products", name: "products", component: () => import("../views/inventory/ProductsView.vue"), meta: { menu: "products" } },
      { path: "inventory", name: "inventory", component: () => import("../views/inventory/InventoryView.vue"), meta: { menu: "inventory" } },
      { path: "stock-counts", name: "stock-counts", component: () => import("../views/inventory/StockCountsView.vue"), meta: { menu: "stockCounts" } },
      { path: "stock-counts/:id", name: "stock-count", component: () => import("../views/inventory/StockCountSheetView.vue"), meta: { menu: "stockCounts" } },
      { path: "transfers", name: "transfers", component: () => import("../views/inventory/TransfersView.vue"), meta: { menu: "transfers" } },
      { path: "purchasing", name: "purchasing", component: () => import("../views/purchasing/PurchasingView.vue"), meta: { menu: "purchases" } },
      { path: "purchasing/:kind(gr|po|sr)/:id", name: "purchase-doc", component: () => import("../views/purchasing/PurchaseDocView.vue"), meta: { menu: "purchases" } },
      { path: "branches", name: "branches", component: () => import("../views/admin/BranchesView.vue"), meta: { menu: "branches" } },
      { path: "users", name: "users", component: () => import("../views/admin/UsersView.vue"), meta: { menu: "users" } },
      { path: "settings", name: "settings", component: () => import("../views/admin/SettingsView.vue"), meta: { menu: "settings" } },
      { path: "audit-logs", name: "audit-logs", component: () => import("../views/admin/AuditLogView.vue"), meta: { menu: "audit" } },
      { path: "backup", name: "backup", component: () => import("../views/admin/BackupView.vue"), meta: { menu: "backup" } },
      { path: "billing", name: "billing", component: () => import("../views/admin/BillingView.vue"), meta: { menu: "billing" } },
    ],
  },

  // SuperAdmin — sariling full-page layout
  {
    path: "/superadmin",
    name: "superadmin",
    component: () => import("../views/superadmin/SuperAdminView.vue"),
    meta: { requiresAuth: true, superAdminOnly: true },
  },

  { path: "/:pathMatch(.*)*", redirect: "/" },
];

const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (auth.token && auth.isExpired) auth.clearSession();

  if (to.meta.guest) return auth.isAuthenticated ? auth.homePath : true;
  if (to.matched.some((r) => r.meta.requiresAuth) && !auth.isAuthenticated) {
    return { name: "login", query: to.fullPath !== "/" ? { redirect: to.fullPath } : {} };
  }
  if (to.matched.some((r) => r.meta.superAdminOnly) && !auth.isSuperAdmin) return auth.homePath;
  if (to.matched.some((r) => r.meta.tenantOnly) && auth.isSuperAdmin) return "/superadmin";

  if (auth.billingLocked && !auth.isSuperAdmin) return to.path === "/billing" ? true : "/billing";

  if (to.meta.perm && !auth.can(to.meta.perm)) return auth.homePath;
  const menuKey = to.meta.menu;
  if (menuKey && !auth.canSeeMenu(menuForRoute(to.path, menuKey))) {
    return to.path === auth.homePath ? true : auth.homePath;
  }
  return true;
});

export default router;
