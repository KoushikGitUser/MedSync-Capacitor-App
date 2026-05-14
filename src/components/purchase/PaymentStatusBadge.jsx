import { useTranslation } from 'react-i18next';

const STATUS_STYLES = {
  paid: 'bg-success/10 text-success',
  partial: 'bg-warning/10 text-warning',
  unpaid: 'bg-danger/10 text-danger',
};

export default function PaymentStatusBadge({ status }) {
  const { t } = useTranslation();
  const key = status || 'unpaid';
  const style = STATUS_STYLES[key] || STATUS_STYLES.unpaid;

  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium uppercase ${style}`}>
      {t(`purchases.${key}`)}
    </span>
  );
}
