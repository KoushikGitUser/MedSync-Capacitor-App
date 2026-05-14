import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

const COLORS = ['#1B6B93', '#2E7D32', '#6B21A8'];

function formatY(value) {
  if (value === 0) return '0';
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(0)}k`;
  return `₹${value}`;
}

export default function PartyTrendChart({ trend }) {
  const { t } = useTranslation();
  const { parties = [], weeks = [] } = trend || {};

  if (!parties.length || !weeks.length) return null;

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.partyTrend')}</p>
      <ResponsiveContainer width="100%" height={100}>
        <AreaChart data={weeks} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <XAxis dataKey="week" tick={{ fontSize: 9, fill: '#9E9E9E' }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatY} tick={{ fontSize: 9, fill: '#9E9E9E' }} axisLine={false} tickLine={false} width={40} tickCount={3} />
          <Tooltip
            formatter={(value, name) => [formatCurrency(value), name]}
            contentStyle={{ fontSize: 11, padding: '4px 8px' }}
          />
          {parties.map((name, i) => (
            <Area
              key={name}
              type="monotone"
              dataKey={name}
              stackId="1"
              stroke={COLORS[i % COLORS.length]}
              fill={COLORS[i % COLORS.length]}
              fillOpacity={0.15 + i * 0.05}
              strokeWidth={1.5}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-3 mt-1">
        {parties.map((name, i) => (
          <span key={name} className="flex items-center gap-1 text-[10px] text-neutral-muted">
            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
