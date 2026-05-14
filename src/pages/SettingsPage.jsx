import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import usePermissions from '@/hooks/usePermissions';
import usePharmacyStore from '@/stores/pharmacyStore';
import { PERMISSIONS } from '@/constants/permissions';
import SettingsMenuItem from '@/components/settings/SettingsMenuItem';
import LanguageSelector from '@/components/settings/LanguageSelector';
import AboutCard from '@/components/settings/AboutCard';
import PrinterCard from '@/components/settings/PrinterCard';
import DataSeedCard from '@/components/settings/DataSeedCard';
import DashboardSettingsCard from '@/components/settings/DashboardSettingsCard';
import PharmacyInfoModal from '@/components/settings/PharmacyInfoModal';
import BackupModal from '@/components/settings/BackupModal';
import InvoiceSettingsModal from '@/components/settings/InvoiceSettingsModal';
import GeminiApiKeyCard from '@/components/settings/GeminiApiKeyCard';
import { deviceRegistrationService } from '@/services/device-registration.service';

export default function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const entityType = pharmacy?.entity_type || 'retailer';
  const isRetailMode = entityType === 'retailer' || entityType === 'both';

  const [showPharmacyModal, setShowPharmacyModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const subInfo = deviceRegistrationService.getSubInfo();

  return (
    <>
      <div className="p-4 flex flex-col gap-3 pb-safe-bottom">
        <h1 className="text-lg font-semibold text-neutral-text">{t('settings.title')}</h1>

        {/* Subscription Info */}
        {subInfo && (
          <div className="bg-white rounded-xl border border-neutral-border p-4 flex flex-col gap-1">
            <p className="text-xs font-semibold text-neutral-muted uppercase  tracking-wide mb-1">Subscription</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-muted">Status</span>
              <span className="font-medium text-neutral-text capitalize">{subInfo.status ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-muted">Expires</span>
              <span className="font-medium text-neutral-text">
                {subInfo.endDate
                  ? new Date(subInfo.endDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
                  : 'No expiry'}
              </span>
            </div>
            {subInfo.daysUntilExpiry !== null && subInfo.daysUntilExpiry !== undefined && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-neutral-muted">Days remaining</span>
                <span className={`font-medium ${subInfo.daysUntilExpiry <= 7 ? 'text-red-600' : subInfo.daysUntilExpiry <= 14 ? 'text-amber-600' : 'text-neutral-text'}`}>
                  {subInfo.daysUntilExpiry} day{subInfo.daysUntilExpiry === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* PRIMARY: Printer — manager+ */}
        {can(PERMISSIONS.MANAGE_PRINTERS) && <PrinterCard />}

        {/* PRIMARY: Pharmacy Info — owner only */}
        {can(PERMISSIONS.EDIT_PHARMACY_INFO) && (
          <SettingsMenuItem
            icon="🏥"
            label={t('settings.pharmacy')}
            subtitle={pharmacy?.name || t('settings.pharmacyInfoDesc')}
            onClick={() => setShowPharmacyModal(true)}
          />
        )}

        {/* PRIMARY: User Management — owner only */}
        {can(PERMISSIONS.MANAGE_USERS) && (
          <SettingsMenuItem
            icon="👥"
            label={t('settings.users')}
            subtitle={t('settings.usersDesc')}
            onClick={() => navigate('/settings/users')}
          />
        )}

        {/* PRIMARY: Linked Partners — all users */}
        <SettingsMenuItem
          icon="🔗"
          label="Linked Partners"
          subtitle="Connect with wholesalers or retailers for invoice sharing"
          onClick={() => navigate('/settings/connections')}
        />

        {/* Advanced Settings toggle */}
        <button
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex items-center justify-between w-full text-sm font-medium text-neutral-muted py-1 mt-1"
        >
          <span>{t('settings.advanced')}</span>
          <svg
            className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showAdvanced && (
          <>
            {/* Invoice Settings — owner only */}
            {can(PERMISSIONS.EDIT_PHARMACY_INFO) && (
              <SettingsMenuItem
                icon="🧾"
                label="Invoice Settings"
                subtitle="Logo, bank details & QR code for PDF invoices"
                onClick={() => setShowInvoiceModal(true)}
              />
            )}

            {/* Customers — retail/both, pharmacist+ */}
            {isRetailMode && can(PERMISSIONS.VIEW_BILL_HISTORY) && (
              <SettingsMenuItem
                icon="👤"
                label={t('customers.title')}
                subtitle={t('customers.settingsDesc')}
                onClick={() => navigate('/customers')}
              />
            )}

            {/* Reports — pharmacist+ */}
            {can(PERMISSIONS.VIEW_REPORTS) && (
              <SettingsMenuItem
                icon="📊"
                label={t('settings.reports')}
                subtitle={t('settings.reportsDesc')}
                onClick={() => navigate('/reports')}
              />
            )}

            {/* Language — all users */}
            <LanguageSelector />

            {/* Backup — owner only */}
            {can(PERMISSIONS.CREATE_BACKUP) && (
              <SettingsMenuItem
                icon="💾"
                label={t('settings.backup')}
                subtitle={t('settings.backupDesc')}
                onClick={() => setShowBackupModal(true)}
              />
            )}

            {/* Sync — manager+ */}
            {can(PERMISSIONS.VIEW_SYNC) && (
              <SettingsMenuItem
                icon="🔄"
                label={t('settings.sync')}
                subtitle={t('settings.syncDesc')}
                onClick={() => navigate('/settings/sync')}
              />
            )}

            {/* Dashboard Preferences — all users */}
            <DashboardSettingsCard />

            {/* Gemini AI OCR key */}
            <GeminiApiKeyCard />

            {/* Data seeder — all users */}
            <DataSeedCard />

            {/* About — all users */}
            <AboutCard />
          </>
        )}
      </div>

      {/* Modals */}
      {showPharmacyModal && (
        <PharmacyInfoModal onClose={() => setShowPharmacyModal(false)} />
      )}
      {showBackupModal && (
        <BackupModal onClose={() => setShowBackupModal(false)} />
      )}
      {showInvoiceModal && (
        <InvoiceSettingsModal onClose={() => setShowInvoiceModal(false)} />
      )}
    </>
  );
}
