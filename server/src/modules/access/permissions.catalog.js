/**
 * Single source of truth for every permission in the admin console.
 * A permission key is "<section>.<action>". Groups store a list of these keys.
 * Superadmin and admin are never restricted; everyone else gets only what their group grants.
 */
export const PERMISSION_SECTIONS = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    description: 'Sales figures and store overview',
    permissions: [
      { key: 'dashboard.view', label: 'View dashboard' },
      { key: 'reports.export', label: 'Export sales reports' }
    ]
  },
  {
    key: 'orders',
    label: 'Orders',
    description: 'Customer orders and delivery assignment',
    permissions: [
      { key: 'orders.view', label: 'View all orders' },
      { key: 'orders.update_status', label: 'Change order status (Packed, Shipped, Cancelled…)' },
      { key: 'orders.assign', label: 'Assign orders to delivery people' }
    ]
  },
  {
    key: 'products',
    label: 'Products',
    description: 'Product catalogue',
    permissions: [
      { key: 'products.view', label: 'View products' },
      { key: 'products.create', label: 'Add products' },
      { key: 'products.edit', label: 'Edit product details, price & images' },
      { key: 'products.delete', label: 'Delete products' }
    ]
  },
  {
    key: 'inventory',
    label: 'Inventory',
    description: 'Stock levels',
    permissions: [
      { key: 'inventory.view', label: 'View inventory & stock alerts' },
      { key: 'inventory.update', label: 'Update stock levels' }
    ]
  },
  {
    key: 'reviews',
    label: 'Reviews',
    description: 'Customer reviews',
    permissions: [
      { key: 'reviews.view', label: 'View reviews' },
      { key: 'reviews.moderate', label: 'Hide / show reviews' }
    ]
  },
  {
    key: 'coupons',
    label: 'Coupons',
    description: 'Discount codes',
    permissions: [
      { key: 'coupons.view', label: 'View coupons' },
      { key: 'coupons.create', label: 'Create coupons' },
      { key: 'coupons.edit', label: 'Edit coupons' },
      { key: 'coupons.delete', label: 'Delete coupons' }
    ]
  },
  {
    key: 'finance',
    label: 'Finance',
    description: 'Payments, cancelled orders and refunds',
    permissions: [
      { key: 'finance.view', label: 'Open the Finance page (payments, cancelled orders, refund status, CSV export)' },
      { key: 'payments.view', label: 'View payment reconciliation on the dashboard' },
      { key: 'payments.refund', label: 'Approve, partly approve, reject or retry refunds' }
    ]
  },
  {
    key: 'accounting',
    label: 'Accounting',
    description: 'General ledger, purchase orders, vendor bills and financial reports',
    permissions: [
      { key: 'accounting.view', label: 'View the ledger, journal, purchase orders, bills and finance documents' },
      { key: 'accounting.reports', label: 'Run, print and export financial reports (trial balance, balance sheet, profit & loss; cash or accrual)' },
      { key: 'accounting.settings', label: 'Business & legal settings: GSTIN, FSSAI and other licences, GST rates, company details, logo, invoice wording' },
      { key: 'accounting.purchases', label: 'Create purchase orders and vendor bills, record payments, upload receipts' },
      { key: 'accounting.journal', label: 'Post and reverse journal entries, manage the chart of accounts, re-post missing entries' },
      { key: 'accounting.payroll', label: 'Staff and payroll: employees, salaries, payslips, paying salaries and staff deductions (private — salary figures)' },
      { key: 'accounting.reconcile', label: 'Bank reconciliation: start, change closing day and statement balance, tick, adjust, post, discard (the journal permission also allows this)' },
      { key: 'accounting.void', label: 'Void a vendor payment entered by mistake (the purchases permission can only void unpaid bills)' },
      { key: 'accounting.unpost', label: 'Unpost a posted bank reconciliation' },
      { key: 'accounting.redate', label: 'Toolbox: change the date of a transaction' },
      { key: 'accounting.delete', label: 'Toolbox: delete a transaction' },
      { key: 'accounting.audit', label: 'See the change history: who changed, deleted or unposted what, and why' }
    ]
  },
  {
    key: 'areas',
    label: 'Delivery areas',
    description: 'Where we deliver: the PIN codes customers can order to',
    permissions: [
      { key: 'areas.view', label: 'View delivery areas and PIN codes' },
      { key: 'areas.edit', label: 'Add / edit / remove delivery areas and switch the delivery restriction on or off' }
    ]
  },
  {
    key: 'customers',
    label: 'Customers',
    description: 'Customer accounts',
    permissions: [
      { key: 'customers.view', label: 'View customer list' },
      { key: 'customers.manage', label: 'Block / unblock customer accounts' }
    ]
  },
  {
    key: 'delivery',
    label: 'Delivery app',
    description: 'For delivery partners using the Delivery page',
    permissions: [
      { key: 'delivery.view', label: 'See assigned deliveries' },
      { key: 'delivery.accept', label: 'Accept open delivery offers' },
      { key: 'delivery.complete', label: 'Start, complete (OTP + photo) or report failed deliveries' }
    ]
  },
  {
    key: 'website',
    label: 'Website content',
    description: 'Homepage and banners',
    permissions: [
      { key: 'homepage.view', label: 'View homepage CMS' },
      { key: 'homepage.edit', label: 'Edit homepage (hero, sale, categories)' },
      { key: 'banners.view', label: 'View banners' },
      { key: 'banners.edit', label: 'Add / edit / delete banners' }
    ]
  },
  {
    key: 'users',
    label: 'Users',
    description: 'The Users page (customer accounts)',
    permissions: [
      { key: 'users.view', label: 'Open the Users page and see customer accounts' },
      { key: 'users.manage', label: 'Edit, suspend / reactivate and delete customer accounts' }
    ]
  },
  {
    key: 'staff',
    label: 'Staff',
    description: 'The Staff page (console & delivery accounts)',
    permissions: [
      { key: 'staff.view', label: 'Open the Staff page and see staff accounts' },
      { key: 'staff.manage', label: 'Create, edit, suspend and remove staff; reset their passwords' }
    ]
  },
  {
    key: 'access',
    label: 'Access control',
    description: 'Who can open the Access Control page and who can change it',
    permissions: [
      { key: 'access.view', label: 'Open Access Control (see groups, permission matrix & staff)' },
      { key: 'access.manage', label: 'Create / edit / delete groups and assign staff to groups' }
    ]
  }
];

/**
 * Things that are deliberately NOT delegable through groups (shown read-only on the permission matrix).
 * `roles` = who may do it.
 */
export const FIXED_ACCESS = [
  { label: 'Grant a permission you do not hold yourself', roles: ['admin', 'superadmin'] },
  { label: 'Create, edit, suspend or remove an Admin account', roles: ['superadmin'] },
  { label: 'Change or reset the Super admin account', roles: ['superadmin'] }
];

export const ALL_PERMISSIONS = PERMISSION_SECTIONS.flatMap((s) => s.permissions.map((p) => p.key));

export function sanitizePermissions(list) {
  const wanted = new Set(Array.isArray(list) ? list.map((p) => String(p)) : []);
  return ALL_PERMISSIONS.filter((key) => wanted.has(key));
}

// Groups created automatically (can be edited, not deleted).
export const SYSTEM_GROUPS = [
  {
    key: 'finance_admin',
    name: 'Finance Admin',
    description: 'Sees payments and cancelled orders, and decides refunds. Cannot change products, stock or staff.',
    permissions: [
      'dashboard.view', 'reports.export',
      'orders.view',
      'finance.view', 'payments.view', 'payments.refund',
      'accounting.view', 'accounting.reports', 'accounting.settings', 'accounting.purchases', 'accounting.journal', 'accounting.payroll', 'accounting.reconcile', 'accounting.void', 'accounting.audit'
    ]
  },
  {
    key: 'inventory_manager',
    name: 'Inventory Manager',
    description: 'Manages stock and orders, assigns deliveries. Can only view everything else.',
    permissions: [
      'dashboard.view',
      'orders.view', 'orders.update_status', 'orders.assign',
      'products.view',
      'inventory.view', 'inventory.update',
      'reviews.view',
      'coupons.view',
      'payments.view',
      'homepage.view', 'banners.view'
    ]
  },
  {
    key: 'delivery_person',
    name: 'Delivery Person',
    description: 'Default for delivery partners: see their deliveries, accept offers, complete with OTP and photo.',
    permissions: ['delivery.view', 'delivery.accept', 'delivery.complete']
  },
  {
    key: 'content_editor',
    name: 'Content Editor',
    description: 'Manages homepage, banners, reviews and product details.',
    permissions: [
      'dashboard.view',
      'products.view', 'products.create', 'products.edit',
      'reviews.view', 'reviews.moderate',
      'homepage.view', 'homepage.edit', 'banners.view', 'banners.edit'
    ]
  }
];
