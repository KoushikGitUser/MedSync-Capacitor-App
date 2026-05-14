import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

const BUCKET_COLORS = ['#2E7D32', '#E65100', '#C62828', '#B71C1C'];

export default function AgingBarsChart({ buckets }) {
  const { t } = useTranslation();

  const { d0_30 = 0, d31_60 = 0, d61_90 = 0, d90plus = 0 } = buckets || {};

  const allZero = d0_30 === 0 && d31_60 === 0 && d61_90 === 0 && d90plus === 0;
  if (allZero) return null;

  const data = [
    { label: '0-30d', value: d0_30 },
    { label: '31-60d', value: d31_60 },
    { label: '61-90d', value: d61_90 },
    { label: '90+d', value: d90plus },
  ];

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.agingTitle')}</p>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: '#616161' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickCount={3}
            width={48}
            tickFormatter={(v) => {
              // BUG FIX: values are in paise. Thresholds must be in paise:
              //   ₹1L  = 10,000,000 paise
              //   ₹1k  = 100,000 paise
              if (v === 0) return '0';
              if (v >= 10000000) return `₹${(v / 10000000).toFixed(1)}L`;
              if (v >= 100000) return `₹${(v / 100000).toFixed(0)}k`;
              return `₹${(v / 100).toFixed(0)}`;
            }}
            tick={{ fontSize: 9, fill: '#9E9E9E' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value, _name, props) => [formatCurrency(value), props.payload?.label]}
            contentStyle={{ fontSize: 11, padding: '4px 8px' }}
            cursor={{ fill: 'rgba(0,0,0,0.05)' }}
          />
          <Bar dataKey="value" isAnimationActive={false} radius={[3, 3, 0, 0]}>
            {data.map((entry, index) => (
              <Cell key={entry.label} fill={BUCKET_COLORS[index]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
