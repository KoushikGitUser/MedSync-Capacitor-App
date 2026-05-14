import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import AuthGuard from './AuthGuard';
import PublicGuard from './PublicGuard';
import RouteGuard from './RouteGuard';
import EntityGuard from './EntityGuard';
import AppLayout from '@/components/common/AppLayout';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import { PERMISSIONS } from '@/constants/permissions';

// B2B pages (lazy-loaded)
const B2BTransactionDetailPage = lazy(() => import('@/pages/B2BTransactionDetailPage'));
const PharmacyConnectionsPage = lazy(() => import('@/pages/settings/PharmacyConnectionsPage'));

// Wholesale pages (lazy-loaded)
const PartyListPage = lazy(() => import('@/pages/wholesale/PartyListPage'));
const PartyFormPage = lazy(() => import('@/pages/wholesale/PartyFormPage'));
const PartyDetailPage = lazy(() => import('@/pages/wholesale/PartyDetailPage'));
const WholesaleInvoiceListPage = lazy(() => import('@/pages/wholesale/WholesaleInvoiceListPage'));
const WholesaleInvoiceFormPage = lazy(() => import('@/pages/wholesale/WholesaleInvoiceFormPage'));
const WholesaleOcrScanPage = lazy(() => import('@/pages/wholesale/WholesaleOcrScanPage'));
const WholesaleInvoiceDetailPage = lazy(() => import('@/pages/wholesale/WholesaleInvoiceDetailPage'));
const PaymentReceiptPage = lazy(() => import('@/pages/wholesale/PaymentReceiptPage'));
const OutstandingDashboardPage = lazy(() => import('@/pages/wholesale/OutstandingDashboardPage'));
const SalesOrderListPage = lazy(() => import('@/pages/wholesale/SalesOrderListPage'));
const SalesOrderFormPage = lazy(() => import('@/pages/wholesale/SalesOrderFormPage'));
const SalesOrderDetailPage = lazy(() => import('@/pages/wholesale/SalesOrderDetailPage'));
const SchemeListPage = lazy(() => import('@/pages/wholesale/SchemeListPage'));
const SchemeFormPage = lazy(() => import('@/pages/wholesale/SchemeFormPage'));
const SalesmanListPage = lazy(() => import('@/pages/wholesale/SalesmanListPage'));
const BeatPlanPage = lazy(() => import('@/pages/wholesale/BeatPlanPage'));
const DeliveryListPage = lazy(() => import('@/pages/wholesale/DeliveryListPage'));
const DeliveryDetailPage = lazy(() => import('@/pages/wholesale/DeliveryDetailPage'));

// Lazy-loaded pages — each page is a separate chunk loaded on first visit
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const OnboardingPage = lazy(() => import('@/pages/OnboardingPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const PosPage = lazy(() => import('@/pages/PosPage'));
const PosOcrScanPage = lazy(() => import('@/pages/PosOcrScanPage'));
const BillHistoryPage = lazy(() => import('@/pages/BillHistoryPage'));
const BillDetailPage = lazy(() => import('@/pages/BillDetailPage'));
const MedicineListPage = lazy(() => import('@/pages/MedicineListPage'));
const MedicineDetailPage = lazy(() => import('@/pages/MedicineDetailPage'));
const MedicineFormPage = lazy(() => import('@/pages/MedicineFormPage'));
const BatchFormPage = lazy(() => import('@/pages/BatchFormPage'));
const PurchaseListPage = lazy(() => import('@/pages/PurchaseListPage'));
const PurchaseFormPage = lazy(() => import('@/pages/PurchaseFormPage'));
const PurchaseOcrScanPage = lazy(() => import('@/pages/PurchaseOcrScanPage'));
const PurchaseCsvImportPage = lazy(() => import('@/pages/PurchaseCsvImportPage'));
const ReturnToDistributorPage = lazy(() => import('@/pages/ReturnToDistributorPage'));
const SupplierFormPage = lazy(() => import('@/pages/SupplierFormPage'));
const SupplierListPage = lazy(() => import('@/pages/SupplierListPage'));
const PurchaseDetailPage = lazy(() => import('@/pages/PurchaseDetailPage'));
const PurchaseOrderDetailPage = lazy(() => import('@/pages/PurchaseOrderDetailPage'));
const InventoryOverviewPage = lazy(() => import('@/pages/InventoryOverviewPage'));
const StockAdjustmentPage = lazy(() => import('@/pages/StockAdjustmentPage'));
const GeneratePoPage = lazy(() => import('@/pages/GeneratePoPage'));
const ReportsMenuPage = lazy(() => import('@/pages/ReportsMenuPage'));
const ReportPage = lazy(() => import('@/pages/ReportPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const SyncStatusPage = lazy(() => import('@/pages/SyncStatusPage'));
const UserManagementPage = lazy(() => import('@/pages/UserManagementPage'));
const CustomerListPage = lazy(() => import('@/pages/CustomerListPage'));
const CustomerFormPage = lazy(() => import('@/pages/CustomerFormPage'));

const PageLoader = (
  <div className="flex items-center justify-center h-32">
    <LoadingSpinner />
  </div>
);

const router = createBrowserRouter([
  // Public routes (with reverse guard)
  {
    element: <PublicGuard />,
    children: [
      {
        path: '/login',
        element: <Suspense fallback={PageLoader}><LoginPage /></Suspense>,
      },
      {
        path: '/onboarding',
        element: <Suspense fallback={PageLoader}><OnboardingPage /></Suspense>,
      },
    ],
  },

  // Protected routes (AuthGuard + AppLayout)
  {
    element: <AuthGuard />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: '/',
            element: <Suspense fallback={PageLoader}><DashboardPage /></Suspense>,
          },
          {
            path: '/dashboard',
            element: <Suspense fallback={PageLoader}><DashboardPage /></Suspense>,
          },

          // POS & Bills — retailer only
          {
            element: <EntityGuard type="retailer" />,
            children: [
              {
                path: '/pos',
                element: <Suspense fallback={PageLoader}><PosPage /></Suspense>,
              },
              {
                path: '/pos/ocr-scan',
                element: <Suspense fallback={PageLoader}><PosOcrScanPage /></Suspense>,
              },
              {
                path: '/bills',
                element: <Suspense fallback={PageLoader}><BillHistoryPage /></Suspense>,
              },
              {
                path: '/bills/:id',
                element: <Suspense fallback={PageLoader}><BillDetailPage /></Suspense>,
              },
              {
                path: '/customers',
                element: <Suspense fallback={PageLoader}><CustomerListPage /></Suspense>,
              },
              {
                path: '/customers/new',
                element: <Suspense fallback={PageLoader}><CustomerFormPage /></Suspense>,
              },
              {
                path: '/customers/:id/edit',
                element: <Suspense fallback={PageLoader}><CustomerFormPage /></Suspense>,
              },
            ],
          },

          // Medicines — /medicines/new BEFORE /medicines/:id
          {
            path: '/medicines',
            element: <Suspense fallback={PageLoader}><MedicineListPage /></Suspense>,
          },
          {
            path: '/medicines/new',
            element: <Suspense fallback={PageLoader}><MedicineFormPage /></Suspense>,
          },
          {
            path: '/medicines/:id',
            element: <Suspense fallback={PageLoader}><MedicineDetailPage /></Suspense>,
          },
          {
            path: '/medicines/:id/edit',
            element: <Suspense fallback={PageLoader}><MedicineFormPage /></Suspense>,
          },
          {
            path: '/medicines/:medicineId/batches/new',
            element: <Suspense fallback={PageLoader}><BatchFormPage /></Suspense>,
          },
          {
            path: '/medicines/:medicineId/batches/:batchId/edit',
            element: <Suspense fallback={PageLoader}><BatchFormPage /></Suspense>,
          },

          // Purchases & Suppliers (manager+)
          {
            element: <RouteGuard permission={PERMISSIONS.VIEW_PURCHASES} />,
            children: [
              {
                path: '/purchases',
                element: <Suspense fallback={PageLoader}><PurchaseListPage /></Suspense>,
              },
              {
                path: '/purchases/new',
                element: <Suspense fallback={PageLoader}><PurchaseFormPage /></Suspense>,
              },
              {
                path: '/purchases/ocr-scan',
                element: <Suspense fallback={PageLoader}><PurchaseOcrScanPage /></Suspense>,
              },
              {
                path: '/purchases/csv-import',
                element: <Suspense fallback={PageLoader}><PurchaseCsvImportPage /></Suspense>,
              },
              {
                path: '/purchases/orders/new',
                element: <Suspense fallback={PageLoader}><GeneratePoPage /></Suspense>,
              },
              {
                path: '/purchases/orders/:id',
                element: <Suspense fallback={PageLoader}><PurchaseOrderDetailPage /></Suspense>,
              },
              {
                path: '/purchases/returns',
                element: <Suspense fallback={PageLoader}><ReturnToDistributorPage /></Suspense>,
              },
              {
                path: '/purchases/:id',
                element: <Suspense fallback={PageLoader}><PurchaseDetailPage /></Suspense>,
              },
              {
                path: '/purchases/:id/edit',
                element: <Suspense fallback={PageLoader}><PurchaseFormPage /></Suspense>,
              },
              {
                path: '/suppliers',
                element: <Suspense fallback={PageLoader}><SupplierListPage /></Suspense>,
              },
              {
                path: '/suppliers/new',
                element: <Suspense fallback={PageLoader}><SupplierFormPage /></Suspense>,
              },
              {
                path: '/suppliers/:id/edit',
                element: <Suspense fallback={PageLoader}><SupplierFormPage /></Suspense>,
              },
            ],
          },

          // Inventory
          {
            path: '/inventory',
            element: <Suspense fallback={PageLoader}><InventoryOverviewPage /></Suspense>,
          },
          {
            element: <RouteGuard permission={PERMISSIONS.ADJUST_STOCK} />,
            children: [
              {
                path: '/inventory/adjust',
                element: <Suspense fallback={PageLoader}><StockAdjustmentPage /></Suspense>,
              },
            ],
          },

          // Reports (pharmacist+)
          {
            element: <RouteGuard permission={PERMISSIONS.VIEW_REPORTS} />,
            children: [
              {
                path: '/reports',
                element: <Suspense fallback={PageLoader}><ReportsMenuPage /></Suspense>,
              },
              {
                path: '/reports/:reportType',
                element: <Suspense fallback={PageLoader}><ReportPage /></Suspense>,
              },
            ],
          },

          // Wholesale — wholesaler only
          {
            element: <EntityGuard type="wholesaler" />,
            children: [{
              element: <RouteGuard permission={PERMISSIONS.VIEW_WHOLESALE_INVOICES} />,
              children: [
              {
                path: '/wholesale/parties',
                element: <Suspense fallback={PageLoader}><PartyListPage /></Suspense>,
              },
              {
                path: '/wholesale/parties/new',
                element: <Suspense fallback={PageLoader}><PartyFormPage /></Suspense>,
              },
              {
                path: '/wholesale/parties/:id',
                element: <Suspense fallback={PageLoader}><PartyDetailPage /></Suspense>,
              },
              {
                path: '/wholesale/parties/:id/edit',
                element: <Suspense fallback={PageLoader}><PartyFormPage /></Suspense>,
              },
              {
                path: '/wholesale/invoices',
                element: <Suspense fallback={PageLoader}><WholesaleInvoiceListPage /></Suspense>,
              },
              {
                path: '/wholesale/invoices/new',
                element: <Suspense fallback={PageLoader}><WholesaleInvoiceFormPage /></Suspense>,
              },
              {
                path: '/wholesale/invoices/ocr-scan',
                element: <Suspense fallback={PageLoader}><WholesaleOcrScanPage /></Suspense>,
              },
              {
                path: '/wholesale/invoices/:id',
                element: <Suspense fallback={PageLoader}><WholesaleInvoiceDetailPage /></Suspense>,
              },
              // W3: Collections
              {
                path: '/wholesale/receipts/new',
                element: <Suspense fallback={PageLoader}><PaymentReceiptPage /></Suspense>,
              },
              {
                path: '/wholesale/outstanding',
                element: <Suspense fallback={PageLoader}><OutstandingDashboardPage /></Suspense>,
              },
              // W4: Sales Orders
              {
                path: '/wholesale/orders',
                element: <Suspense fallback={PageLoader}><SalesOrderListPage /></Suspense>,
              },
              {
                path: '/wholesale/orders/new',
                element: <Suspense fallback={PageLoader}><SalesOrderFormPage /></Suspense>,
              },
              {
                path: '/wholesale/orders/:id',
                element: <Suspense fallback={PageLoader}><SalesOrderDetailPage /></Suspense>,
              },
              // W5: Schemes
              {
                path: '/wholesale/schemes',
                element: <Suspense fallback={PageLoader}><SchemeListPage /></Suspense>,
              },
              {
                path: '/wholesale/schemes/new',
                element: <Suspense fallback={PageLoader}><SchemeFormPage /></Suspense>,
              },
              {
                path: '/wholesale/schemes/:id/edit',
                element: <Suspense fallback={PageLoader}><SchemeFormPage /></Suspense>,
              },
              // W6: Salesman & Beat
              {
                path: '/wholesale/salesmen',
                element: <Suspense fallback={PageLoader}><SalesmanListPage /></Suspense>,
              },
              {
                path: '/wholesale/beat-plan',
                element: <Suspense fallback={PageLoader}><BeatPlanPage /></Suspense>,
              },
              // W7: Deliveries
              {
                path: '/wholesale/deliveries',
                element: <Suspense fallback={PageLoader}><DeliveryListPage /></Suspense>,
              },
              {
                path: '/wholesale/deliveries/:id',
                element: <Suspense fallback={PageLoader}><DeliveryDetailPage /></Suspense>,
              },
            ],
          }],
          },

          // B2B
          {
            path: '/b2b/transactions/:id',
            element: <Suspense fallback={PageLoader}><B2BTransactionDetailPage /></Suspense>,
          },

          // Settings
          {
            path: '/settings',
            element: <Suspense fallback={PageLoader}><SettingsPage /></Suspense>,
          },
          {
            path: '/settings/sync',
            element: <Suspense fallback={PageLoader}><SyncStatusPage /></Suspense>,
          },
          {
            path: '/settings/connections',
            element: <Suspense fallback={PageLoader}><PharmacyConnectionsPage /></Suspense>,
          },

          // User management (owner only)
          {
            element: <RouteGuard permission={PERMISSIONS.MANAGE_USERS} />,
            children: [
              {
                path: '/settings/users',
                element: <Suspense fallback={PageLoader}><UserManagementPage /></Suspense>,
              },
            ],
          },
        ],
      },
    ],
  },

  // Catch-all: redirect to dashboard
  { path: '*', element: <Navigate to="/dashboard" replace /> },
]);

export default router;
