import { useTranslation } from 'react-i18next';

const MODE_STYLES = {
  cash: 'bg-success/10 text-success',
  upi: 'bg-blue-50 text-blue-600',
  card: 'bg-purple-50 text-purple-600',
  credit: 'bg-warning/10 text-warning',
};

export default function PaymentModeBadge({ mode }) {
  const { t } = useTranslation();
  const key = mode || 'cash';
  const style = MODE_STYLES[key] || MODE_STYLES.cash;

  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium uppercase ${style}`}>
      {t(`pos.${key}`)}
    </span>
  );
}
