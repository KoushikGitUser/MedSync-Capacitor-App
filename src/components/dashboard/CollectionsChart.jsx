import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

function shortDay(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { weekday: 'short' });
}

function formatY(value) {
  // BUG FIX: values are in paise. Thresholds must be in paise:
  //   ₹1L  = 10,000,000 paise
  //   ₹1k  = 100,000 paise
  if (value === 0) return '0';
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(1)}L`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(0)}k`;
  return `₹${(value / 100).toFixed(0)}`;
}

export default function CollectionsChart({ data }) {
  const { t } = useTranslation();

  const allZero = !data || data.length === 0 || data.every((d) => !d.invoiced && !d.collected);
  if (allZero) return null;

  const chartData = data.map((d) => ({ ...d, label: shortDay(d.day) }));

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.collectionsVsInvoicing')}</p>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={chartData} barGap={2} barCategoryGap="20%" margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#9E9E9E' }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatY} tick={{ fontSize: 9, fill: '#9E9E9E' }} axisLine={false} tickLine={false} width={40} tickCount={3} />
          <Tooltip
            formatter={(value, name) => [formatCurrency(value), name === 'invoiced' ? t('dashboard.invoiced') : t('dashboard.collected')]}
            labelFormatter={(label) => label}
            contentStyle={{ fontSize: 11, padding: '4px 8px' }}
            cursor={{ fill: 'rgba(0,0,0,0.04)' }}
          />
          <Bar dataKey="invoiced" fill="#1B6B93" radius={[2, 2, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="collected" fill="#2E7D32" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex gap-4 mt-1 justify-center">
        <span className="flex items-center gap-1 text-[10px] text-neutral-muted">
          <span className="w-2 h-2 rounded-sm bg-[#1B6B93] inline-block" />{t('dashboard.invoiced')}
        </span>
        <span className="flex items-center gap-1 text-[10px] text-neutral-muted">
          <span className="w-2 h-2 rounded-sm bg-[#2E7D32] inline-block" />{t('dashboard.collected')}
        </span>
      </div>
    </div>
  );
}
