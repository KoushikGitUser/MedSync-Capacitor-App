const MESSAGES = {
  blocked: {
    title: 'Account suspended',
    body: 'Your account has been suspended. Please contact your administrator to restore access.',
  },
  expired: {
    title: 'Subscription expired',
    body: 'Your subscription has expired. Please contact your administrator to renew.',
  },
  required: {
    title: 'No active subscription',
    body: 'No active subscription was found for this account. Please contact your administrator.',
  },
};

export default function SubscriptionBlockPage({ status = 'required', expiredAt }) {
  const { title, body } = MESSAGES[status] ?? MESSAGES.required;

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-6 gap-4 bg-neutral-bg">
      <div className="w-12 h-12 rounded-full bg-warning/10 flex items-center justify-center mb-2">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="w-6 h-6 text-warning"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>

      <p className="text-lg font-semibold text-neutral-text text-center">{title}</p>

      {status === 'expired' && expiredAt && (
        <p className="text-xs text-neutral-muted">
          Expired on {new Date(expiredAt).toLocaleDateString()}
        </p>
      )}

      <p className="text-sm text-neutral-muted text-center max-w-xs">{body}</p>
    </div>
  );
}
