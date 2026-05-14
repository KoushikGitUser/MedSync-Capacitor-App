import { PieChart, Pie, Cell } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

const COLORS = {
  cash: '#2E7D32',
  upi: '#1B6B93',
  card: '#6B21A8',
  credit: '#E65100',
};

const GREY = '#E0E0E0';

export default function PaymentDonutChart({ summary }) {
  const { t } = useTranslation();

  const cashVal = summary?.cash_total || 0;
  const upiVal = summary?.upi_total || 0;
  const cardVal = summary?.card_total || 0;
  const creditVal = summary?.credit_total || 0;

  const total = cashVal + upiVal + cardVal + creditVal;
  const allZero = total === 0;

  const data = allZero
    ? [{ name: 'empty', value: 1 }]
    : [
        { name: 'cash', value: cashVal },
        { name: 'upi', value: upiVal },
        { name: 'card', value: cardVal },
        { name: 'credit', value: creditVal },
      ].filter((d) => d.value > 0);

  const modes = [
    { key: 'cash', label: t('dashboard.cashSales'), value: cashVal },
    { key: 'upi', label: t('dashboard.upiSales'), value: upiVal },
    { key: 'card', label: t('dashboard.cardSales'), value: cardVal },
    { key: 'credit', label: t('dashboard.creditSales'), value: creditVal },
  ];

  return (
    <div className="flex items-center gap-3 mb-3">
      <div className="shrink-0">
        <PieChart width={80} height={80}>
          <Pie
            data={data}
            cx={36}
            cy={36}
            innerRadius={24}
            outerRadius={36}
            dataKey="value"
            strokeWidth={0}
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell
                key={entry.name}
                fill={allZero ? GREY : (COLORS[entry.name] || GREY)}
              />
            ))}
          </Pie>
        </PieChart>
      </div>

      <div className="flex-1 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {modes.map((mode) => (
          <div key={mode.key} className="flex items-start gap-1">
            <span
              className="mt-0.5 shrink-0 w-2 h-2 rounded-full"
              style={{ backgroundColor: COLORS[mode.key] }}
            />
            <div className="min-w-0">
              <p className="text-[10px] text-neutral-muted leading-tight truncate">{mode.label}</p>
              <p className="text-xs font-semibold text-neutral-text">
                {allZero ? '—' : formatCurrency(mode.value)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
