import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import usePharmacyStore from '@/stores/pharmacyStore';
import { getTabsForEntity } from '@/constants/nav-tabs';

export default function BottomNav() {
  const { t } = useTranslation();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const entityType = pharmacy?.entity_type || 'retailer';
  const tabs = getTabsForEntity(entityType);

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-neutral-border flex items-stretch z-50" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center py-2 min-h-touch transition-colors ${
                tab.isPrimary && isActive
                  ? 'text-primary bg-primary-50'
                  : tab.isPrimary
                    ? 'text-primary'
                    : isActive
                      ? 'text-primary'
                      : 'text-neutral-muted'
              }`
            }
          >
            <Icon className="w-6 h-6" />
            <span className="text-[11px] mt-0.5 font-medium">{t(tab.labelKey)}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
