import { useState } from 'react';
import { deviceRegistrationService } from '@/services/device-registration.service';

export default function DeviceLimitPage({ activeDevices = [] }) {
  const [replacing, setReplacing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSwap() {
    if (!selectedId) return;
    setLoading(true);
    setError('');
    try {
      await deviceRegistrationService.swap(selectedId);
      // Restart the bootstrap — device is now registered
      window.location.reload();
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-6 gap-4 bg-neutral-bg">
      <div className="w-12 h-12 rounded-full bg-danger/10 flex items-center justify-center mb-2">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="w-6 h-6 text-danger"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
          />
        </svg>
      </div>

      <p className="text-lg font-semibold text-neutral-text text-center">
        Device limit reached
      </p>

      {!replacing ? (
        <>
          <p className="text-sm text-neutral-muted text-center max-w-xs">
            Your account is already active on {activeDevices.length} device
            {activeDevices.length !== 1 ? 's' : ''}.
          </p>

          {activeDevices.length > 0 && (
            <ul className="w-full max-w-xs divide-y divide-neutral-border rounded-xl border border-neutral-border overflow-hidden">
              {activeDevices.map((d) => (
                <li key={d.id} className="px-4 py-3 bg-white">
                  <p className="text-sm font-medium text-neutral-text">
                    {d.device_label || 'Unknown device'}
                  </p>
                  <p className="text-[11px] text-neutral-muted">
                    Last active:{' '}
                    {d.last_active
                      ? new Date(d.last_active).toLocaleDateString()
                      : 'Unknown'}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="w-full max-w-xs flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => setReplacing(true)}
              className="w-full text-sm font-medium text-white bg-primary rounded-xl py-2.5"
            >
              Replace a device
            </button>
            <p className="text-[11px] text-neutral-muted text-center">
              Or contact your administrator to increase your device limit.
            </p>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-neutral-muted text-center max-w-xs">
            Choose which device to replace with this one. That device will be
            signed out immediately.
          </p>

          <ul className="w-full max-w-xs divide-y divide-neutral-border rounded-xl border border-neutral-border overflow-hidden">
            {activeDevices.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                    selectedId === d.id ? 'bg-primary/5' : 'bg-white'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex-shrink-0 transition-colors ${
                      selectedId === d.id
                        ? 'border-primary bg-primary'
                        : 'border-neutral-border bg-white'
                    }`}
                  />
                  <span className="flex flex-col">
                    <span className="text-sm font-medium text-neutral-text">
                      {d.device_label || 'Unknown device'}
                    </span>
                    <span className="text-[11px] text-neutral-muted">
                      Last active:{' '}
                      {d.last_active
                        ? new Date(d.last_active).toLocaleDateString()
                        : 'Unknown'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {error && (
            <p className="text-xs text-danger text-center max-w-xs">{error}</p>
          )}

          <div className="w-full max-w-xs flex flex-col gap-2">
            <button
              type="button"
              onClick={handleSwap}
              disabled={!selectedId || loading}
              className="w-full text-sm font-medium text-white bg-danger rounded-xl py-2.5 disabled:opacity-40"
            >
              {loading ? 'Replacing…' : 'Replace selected device'}
            </button>
            <button
              type="button"
              onClick={() => { setReplacing(false); setSelectedId(null); setError(''); }}
              className="w-full text-sm text-neutral-muted py-2"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}
