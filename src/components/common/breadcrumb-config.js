/**
 * Breadcrumb configuration for every route in the app.
 *
 * Each entry maps a URL pattern (regex) to a page label and an optional
 * list of parent paths. Parents must reference a route that has a `path`
 * field (so its label can be looked up).
 *
 * Used by:
 *   - PageBreadcrumb  – desktop trail (md+ only)
 *   - BackButton      – auto-fills the "← Section" label on mobile & web
 */

const ROUTE_CRUMBS = [
  // ── Dashboard ──────────────────────────────────────────────────────────
  { re: /^\/$/, label: 'Dashboard', path: '/' },
  { re: /^\/dashboard$/, label: 'Dashboard', path: '/dashboard' },

  // ── POS / Bills ────────────────────────────────────────────────────────
  { re: /^\/pos$/, label: 'POS Billing', path: '/pos' },
  { re: /^\/pos\/ocr-scan$/, label: 'Scan Prescription', parents: ['/pos'] },
  { re: /^\/bills$/, label: 'Bill History', path: '/bills' },
  { re: /^\/bills\/[^/]+$/, label: 'Bill Detail', parents: ['/bills'] },
  { re: /^\/customers$/, label: 'Customers', path: '/customers' },
  { re: /^\/customers\/new$/, label: 'New Customer', parents: ['/customers'] },
  { re: /^\/customers\/[^/]+\/edit$/, label: 'Edit Customer', parents: ['/customers'] },

  // ── Medicines ──────────────────────────────────────────────────────────
  { re: /^\/medicines$/, label: 'Medicines', path: '/medicines' },
  { re: /^\/medicines\/new$/, label: 'New Medicine', parents: ['/medicines'] },
  { re: /^\/medicines\/[^/]+\/batches\/[^/]+\/edit$/, label: 'Edit Batch', parents: ['/medicines'] },
  { re: /^\/medicines\/[^/]+\/batches\/new$/, label: 'Add Batch', parents: ['/medicines'] },
  { re: /^\/medicines\/[^/]+\/edit$/, label: 'Edit Medicine', parents: ['/medicines'] },
  { re: /^\/medicines\/[^/]+$/, label: 'Medicine Detail', parents: ['/medicines'] },

  // ── Purchases ──────────────────────────────────────────────────────────
  { re: /^\/purchases$/, label: 'Purchases', path: '/purchases' },
  { re: /^\/purchases\/new$/, label: 'Receive Stock', parents: ['/purchases'] },
  { re: /^\/purchases\/ocr-scan$/, label: 'Scan Invoice', parents: ['/purchases'] },
  { re: /^\/purchases\/csv-import$/, label: 'CSV Import', parents: ['/purchases'] },
  { re: /^\/purchases\/orders\/new$/, label: 'New Purchase Order', parents: ['/purchases'] },
  { re: /^\/purchases\/orders\/[^/]+$/, label: 'Order Detail', parents: ['/purchases'] },
  { re: /^\/purchases\/returns$/, label: 'Return to Distributor', parents: ['/purchases'] },
  { re: /^\/purchases\/[^/]+\/edit$/, label: 'Edit Receipt', parents: ['/purchases'] },
  { re: /^\/purchases\/[^/]+$/, label: 'Receipt Detail', parents: ['/purchases'] },

  // ── Suppliers ──────────────────────────────────────────────────────────
  { re: /^\/suppliers$/, label: 'Suppliers', path: '/suppliers' },
  { re: /^\/suppliers\/new$/, label: 'New Supplier', parents: ['/suppliers'] },
  { re: /^\/suppliers\/[^/]+\/edit$/, label: 'Edit Supplier', parents: ['/suppliers'] },

  // ── Inventory ──────────────────────────────────────────────────────────
  { re: /^\/inventory$/, label: 'Inventory', path: '/inventory' },
  { re: /^\/inventory\/adjust$/, label: 'Stock Adjustment', parents: ['/inventory'] },

  // ── Reports ────────────────────────────────────────────────────────────
  { re: /^\/reports$/, label: 'Reports', path: '/reports' },
  { re: /^\/reports\/[^/]+$/, label: 'Report', parents: ['/reports'] },

  // ── Settings ───────────────────────────────────────────────────────────
  { re: /^\/settings$/, label: 'Settings', path: '/settings' },
  { re: /^\/settings\/sync$/, label: 'Sync Status', parents: ['/settings'] },
  { re: /^\/settings\/users$/, label: 'User Management', parents: ['/settings'] },

  // ── Wholesale ──────────────────────────────────────────────────────────
  { re: /^\/wholesale\/parties$/, label: 'Parties', path: '/wholesale/parties' },
  { re: /^\/wholesale\/parties\/new$/, label: 'New Party', parents: ['/wholesale/parties'] },
  { re: /^\/wholesale\/parties\/[^/]+\/edit$/, label: 'Edit Party', parents: ['/wholesale/parties'] },
  { re: /^\/wholesale\/parties\/[^/]+$/, label: 'Party Detail', parents: ['/wholesale/parties'] },

  { re: /^\/wholesale\/invoices$/, label: 'Invoices', path: '/wholesale/invoices' },
  { re: /^\/wholesale\/invoices\/ocr-scan$/, label: 'Scan Invoice', parents: ['/wholesale/invoices'] },
  { re: /^\/wholesale\/invoices\/new$/, label: 'New Invoice', parents: ['/wholesale/invoices'] },
  { re: /^\/wholesale\/invoices\/[^/]+$/, label: 'Invoice Detail', parents: ['/wholesale/invoices'] },

  { re: /^\/wholesale\/outstanding$/, label: 'Outstanding', path: '/wholesale/outstanding' },
  { re: /^\/wholesale\/receipts\/new$/, label: 'Payment Receipt', parents: ['/wholesale/outstanding'] },

  { re: /^\/wholesale\/orders$/, label: 'Sales Orders', path: '/wholesale/orders' },
  { re: /^\/wholesale\/orders\/new$/, label: 'New Order', parents: ['/wholesale/orders'] },
  { re: /^\/wholesale\/orders\/[^/]+$/, label: 'Order Detail', parents: ['/wholesale/orders'] },

  { re: /^\/wholesale\/schemes$/, label: 'Schemes', path: '/wholesale/schemes' },
  { re: /^\/wholesale\/schemes\/new$/, label: 'New Scheme', parents: ['/wholesale/schemes'] },
  { re: /^\/wholesale\/schemes\/[^/]+\/edit$/, label: 'Edit Scheme', parents: ['/wholesale/schemes'] },

  { re: /^\/wholesale\/salesmen$/, label: 'Salesmen', path: '/wholesale/salesmen' },
  { re: /^\/wholesale\/beat-plan$/, label: 'Beat Plan', path: '/wholesale/beat-plan' },

  { re: /^\/wholesale\/deliveries$/, label: 'Deliveries', path: '/wholesale/deliveries' },
  { re: /^\/wholesale\/deliveries\/[^/]+$/, label: 'Delivery Detail', parents: ['/wholesale/deliveries'] },
];

/** Find the config entry matching a pathname. */
function matchRoute(pathname) {
  return ROUTE_CRUMBS.find((r) => r.re.test(pathname)) || null;
}

/** Get the label for a known path (used to resolve parent labels). */
function getLabelForPath(path) {
  const entry = ROUTE_CRUMBS.find((r) => r.path === path);
  return entry?.label || null;
}

/**
 * Build the full breadcrumb chain for a pathname.
 * Returns an array of { label, path } where path is null for the current page.
 */
export function buildCrumbs(pathname) {
  const route = matchRoute(pathname);
  if (!route) return [];

  const crumbs = [];

  for (const parentPath of (route.parents || [])) {
    const label = getLabelForPath(parentPath);
    if (label) crumbs.push({ label, path: parentPath });
  }

  crumbs.push({ label: route.label, path: null }); // current page — no link
  return crumbs;
}

/**
 * Get just the parent section label for the back button.
 * e.g. at "/purchases/new" returns "Purchases"
 */
export function getParentLabel(pathname) {
  const route = matchRoute(pathname);
  if (!route || !route.parents?.length) return null;
  const parentPath = route.parents[route.parents.length - 1];
  return getLabelForPath(parentPath);
}

/**
 * Get the current page label.
 * e.g. at "/purchases/new" returns "Receive Stock"
 */
export function getCurrentLabel(pathname) {
  const route = matchRoute(pathname);
  return route?.label || null;
}
