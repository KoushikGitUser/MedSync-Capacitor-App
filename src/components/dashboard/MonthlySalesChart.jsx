import { ResponsiveContainer, BarChart, Bar, YAxis, Tooltip } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

function formatYAxis(value) {
  if (value === 0) return '0';
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(0)}k`;
  return `₹${value}`;
}

export default function MonthlySalesChart({ data }) {
  const { t } = useTranslation();

  const allZero = !data || data.length === 0 || data.every((d) => (d.total || 0) === 0);

  if (allZero) {
    return (
      <div className="h-[80px] flex items-center justify-center">
        <p className="text-[11px] text-neutral-muted">{t('common.noData')}</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={80}>
      <BarChart data={data} barCategoryGap="2%" margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
        <YAxis
          orientation="right"
          tickCount={3}
          width={40}
          tickFormatter={formatYAxis}
          tick={{ fontSize: 9, fill: '#9E9E9E' }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          formatter={(value) => [formatCurrency(value), '']}
          labelFormatter={() => ''}
          contentStyle={{ fontSize: 11, padding: '4px 8px' }}
          cursor={{ fill: 'rgba(0,0,0,0.05)' }}
        />
        <Bar dataKey="total" fill="#1B6B93" isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
