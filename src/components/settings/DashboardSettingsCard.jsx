import { useTranslation } from 'react-i18next';
import useDashboardPrefs from '@/hooks/useDashboardPrefs';

function ToggleRow({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <p className="text-sm text-neutral-text">{label}</p>
      <button
        onClick={() => onChange(!value)}
        className={`relative w-10 h-6 rounded-full transition-colors ${value ? 'bg-primary' : 'bg-neutral-300'}`}
        role="switch"
        aria-checked={value}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${value ? 'translate-x-4' : 'translate-x-0'}`} />
      </button>
    </div>
  );
}

function SelectRow({ label, value, options, onChange }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <p className="text-sm text-neutral-text">{label}</p>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-sm text-neutral-text border border-neutral-border rounded-lg px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

export default function DashboardSettingsCard() {
  const { t } = useTranslation();
  const { showCharts, comparisonPeriod, topItemsCount, chartPeriod, update } = useDashboardPrefs();

  return (
    <div className="card px-4 py-2">
      <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide pt-2 pb-1">
        {t('settings.dashboardTitle')}
      </p>
      <div className="divide-y divide-neutral-border/50">
        <ToggleRow
          label={t('settings.showCharts')}
          value={showCharts}
          onChange={(v) => update('showCharts', v)}
        />
        <SelectRow
          label={t('settings.comparisonPeriod')}
          value={comparisonPeriod}
          options={[
            { value: 'yesterday', label: t('settings.yesterday') },
            { value: 'last_week', label: t('settings.lastWeekSameDay') },
            { value: 'last_month', label: t('settings.lastMonth') },
          ]}
          onChange={(v) => update('comparisonPeriod', v)}
        />
        <SelectRow
          label={t('settings.topItemsCount')}
          value={String(topItemsCount)}
          options={[
            { value: '3', label: '3' },
            { value: '5', label: '5' },
            { value: '10', label: '10' },
          ]}
          onChange={(v) => update('topItemsCount', Number(v))}
        />
        <SelectRow
          label={t('settings.chartPeriod')}
          value={String(chartPeriod)}
          options={[
            { value: '7', label: t('settings.days7') },
            { value: '14', label: t('settings.days14') },
            { value: '30', label: t('settings.days30') },
          ]}
          onChange={(v) => update('chartPeriod', Number(v))}
        />
      </div>
    </div>
  );
}
