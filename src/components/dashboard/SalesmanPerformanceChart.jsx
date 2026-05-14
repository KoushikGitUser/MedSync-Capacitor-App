import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-neutral-border rounded px-2 py-1.5 text-xs shadow-sm">
      <p className="font-medium text-neutral-text mb-0.5">{d.salesman_name}</p>
      <p className="text-neutral-text">{formatCurrency(d.total_sales)}</p>
      {d.target_amount > 0 && (
        <p className="text-neutral-muted">Target: {formatCurrency(d.target_amount)}</p>
      )}
    </div>
  );
}

export default function SalesmanPerformanceChart({ data }) {
  const { t } = useTranslation();

  const active = (data || []).filter((d) => d.total_sales > 0 || d.target_amount > 0);
  if (!active.length) return null;

  const maxTarget = Math.max(...active.map((d) => d.target_amount || 0));
  const chartData = active.map((d) => ({ ...d, salesman_name: truncate(d.salesman_name, 12) }));

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.salesmanPerformance')}</p>
      <ResponsiveContainer width="100%" height={Math.max(80, chartData.length * 28)}>
        <BarChart layout="vertical" data={chartData} margin={{ top: 0, right: 60, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="salesman_name"
            width={80}
            tick={{ fontSize: 10, fill: '#616161' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
          <Bar
            dataKey="total_sales"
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
          {maxTarget > 0 && (
            <ReferenceLine x={maxTarget} stroke="#E65100" strokeDasharray="3 3" strokeWidth={1.5} />
          )}
        </BarChart>
      </ResponsiveContainer>
      {maxTarget > 0 && (
        <div className="flex items-center gap-1 mt-1 justify-end">
          <span className="w-4 border-t-2 border-dashed border-[#E65100]" />
          <span className="text-[10px] text-neutral-muted">{t('dashboard.target')}</span>
        </div>
      )}
    </div>
  );
}
