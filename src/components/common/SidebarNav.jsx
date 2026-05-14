import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import usePharmacyStore from '@/stores/pharmacyStore';
import { getTabsForEntity } from '@/constants/nav-tabs';

export default function SidebarNav() {
  const { t } = useTranslation();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const entityType = pharmacy?.entity_type || 'retailer';
  const tabs = getTabsForEntity(entityType);

  return (
    <aside className="hidden md:flex flex-col w-52 bg-white border-r border-neutral-border flex-shrink-0">
      <nav className="flex flex-col py-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-50 text-primary'
                    : 'text-neutral-muted hover:bg-neutral-surface'
                }`
              }
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span>{t(tab.labelKey)}</span>
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}
