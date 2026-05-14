import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-neutral-border rounded px-2 py-1.5 text-xs shadow-sm">
      <p className="font-medium text-neutral-text mb-0.5">{d.name}</p>
      <p className="text-neutral-muted">{formatCurrency(d.total_revenue)}</p>
      <p className="text-neutral-muted">{d.total_qty} units</p>
    </div>
  );
}

export default function TopMedicinesCard({ data, itemCount = 5 }) {
  const { t } = useTranslation();

  const empty = !data || data.length === 0;
  const barHeight = 32;
  const chartHeight = Math.max(80, (data?.length || itemCount) * barHeight);

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.topMedicines')}</p>

      {empty ? (
        <p className="text-xs text-neutral-muted py-4 text-center">{t('dashboard.noSalesWeek')}</p>
      ) : (
        <ResponsiveContainer width="100%" height={chartHeight}>
          <BarChart
            layout="vertical"
            data={data.map((d) => ({ ...d, name: truncate(d.name, 18) }))}
            margin={{ top: 0, right: 60, left: 0, bottom: 0 }}
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={110}
              tick={{ fontSize: 10, fill: '#616161' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
            <Bar
              dataKey="total_revenue"
              fill="#1B6B93"
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
              label={{
                position: 'right',
                formatter: (v) => formatCurrency(v),
                fontSize: 9,
                fill: '#9E9E9E',
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
