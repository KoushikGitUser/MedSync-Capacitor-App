export const PERMISSIONS = {
  // Dashboard
  VIEW_DASHBOARD: 'view_dashboard',

  // POS & Bills
  CREATE_BILL: 'create_bill',
  APPLY_DISCOUNT: 'apply_discount',
  VOID_BILL: 'void_bill',
  VIEW_BILL_HISTORY: 'view_bill_history',

  // Medicines
  VIEW_MEDICINES: 'view_medicines',
  ADD_MEDICINE: 'add_medicine',
  EDIT_MEDICINE: 'edit_medicine',
  DELETE_MEDICINE: 'delete_medicine',
  ADJUST_STOCK: 'adjust_stock',

  // Purchases
  VIEW_PURCHASES: 'view_purchases',
  CREATE_PURCHASE: 'create_purchase',
  EDIT_PURCHASE: 'edit_purchase',

  // Reports
  VIEW_REPORTS: 'view_reports',
  EXPORT_REPORTS: 'export_reports',

  // Settings & Admin
  VIEW_SETTINGS: 'view_settings',
  EDIT_PHARMACY_INFO: 'edit_pharmacy_info',
  MANAGE_USERS: 'manage_users',
  MANAGE_PRINTERS: 'manage_printers',
  VIEW_SYNC: 'view_sync',
  TRIGGER_SYNC: 'trigger_sync',
  CREATE_BACKUP: 'create_backup',

  // Wholesale
  VIEW_PARTIES: 'view_parties',
  MANAGE_PARTIES: 'manage_parties',
  VIEW_WHOLESALE_INVOICES: 'view_wholesale_invoices',
  CREATE_WHOLESALE_INVOICE: 'create_wholesale_invoice',
  EDIT_WHOLESALE_INVOICE: 'edit_wholesale_invoice',
};

export const ROLES = {
  OWNER: 'owner',
  MANAGER: 'manager',
  PHARMACIST: 'pharmacist',
  CASHIER: 'cashier',
};

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

export const ROLE_PERMISSIONS = {
  owner: ALL_PERMISSIONS,

  manager: [
    PERMISSIONS.VIEW_DASHBOARD,
    PERMISSIONS.CREATE_BILL,
    PERMISSIONS.APPLY_DISCOUNT,
    PERMISSIONS.VOID_BILL,
    PERMISSIONS.VIEW_BILL_HISTORY,
    PERMISSIONS.VIEW_MEDICINES,
    PERMISSIONS.ADD_MEDICINE,
    PERMISSIONS.EDIT_MEDICINE,
    PERMISSIONS.ADJUST_STOCK,
    PERMISSIONS.VIEW_PURCHASES,
    PERMISSIONS.CREATE_PURCHASE,
    PERMISSIONS.EDIT_PURCHASE,
    PERMISSIONS.VIEW_REPORTS,
    PERMISSIONS.EXPORT_REPORTS,
    PERMISSIONS.VIEW_SETTINGS,
    PERMISSIONS.MANAGE_PRINTERS,
    PERMISSIONS.VIEW_SYNC,
    PERMISSIONS.VIEW_PARTIES,
    PERMISSIONS.MANAGE_PARTIES,
    PERMISSIONS.VIEW_WHOLESALE_INVOICES,
    PERMISSIONS.CREATE_WHOLESALE_INVOICE,
    PERMISSIONS.EDIT_WHOLESALE_INVOICE,
  ],

  pharmacist: [
    PERMISSIONS.VIEW_DASHBOARD,
    PERMISSIONS.CREATE_BILL,
    PERMISSIONS.VIEW_BILL_HISTORY,
    PERMISSIONS.VIEW_MEDICINES,
    PERMISSIONS.ADD_MEDICINE,
    PERMISSIONS.VIEW_PURCHASES,
    PERMISSIONS.VIEW_REPORTS,
    PERMISSIONS.VIEW_PARTIES,
    PERMISSIONS.VIEW_WHOLESALE_INVOICES,
    PERMISSIONS.CREATE_WHOLESALE_INVOICE,
  ],

  cashier: [
    PERMISSIONS.VIEW_DASHBOARD,
    PERMISSIONS.CREATE_BILL,
    PERMISSIONS.VIEW_BILL_HISTORY,
    PERMISSIONS.VIEW_MEDICINES,
  ],
};

// Legacy 'staff' role maps to 'pharmacist'
ROLE_PERMISSIONS.staff = ROLE_PERMISSIONS.pharmacist;

const ROLE_HIERARCHY = ['cashier', 'pharmacist', 'staff', 'manager', 'owner'];

/**
 * Check if a role is at least as high as the required role.
 */
export function isRoleAtLeast(userRole, requiredRole) {
  const effectiveRole = userRole === 'staff' ? 'pharmacist' : userRole;
  return ROLE_HIERARCHY.indexOf(effectiveRole) >= ROLE_HIERARCHY.indexOf(requiredRole);
}
