import { useState, useEffect, useCallback } from 'react';
import BackButton from '@/components/common/BackButton';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import useToast from '@/hooks/useToast';
import usePharmacyStore from '@/stores/pharmacyStore';
import b2bService from '@/services/b2b.service';

function StatusBadge({ status }) {
  const map = {
    pending: 'bg-amber-100 text-amber-700',
    active:  'bg-green-100 text-green-700',
    revoked: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${map[status] || map.pending}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function RelationshipBadge({ relationship }) {
  return (
    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
      {relationship === 'supplier' ? 'Supplier' : 'Customer'}
    </span>
  );
}

const AUTO_SHARE_KEY = 'medsync:b2b_auto_share';

export default function PharmacyConnectionsPage() {
  const { showToast } = useToast();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);

  const [connections, setConnections] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [autoShare, setAutoShare] = useState(() => localStorage.getItem(AUTO_SHARE_KEY) === '1');

  // Generate code state
  const [generatedCode, setGeneratedCode] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Connect by code state
  const [connectCode, setConnectCode] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);

  const toggleAutoShare = () => {
    const next = !autoShare;
    setAutoShare(next);
    localStorage.setItem(AUTO_SHARE_KEY, next ? '1' : '0');
    showToast({ message: next ? 'Auto-share enabled' : 'Auto-share disabled', type: 'success' });
  };

  const loadConnections = useCallback(async () => {
    try {
      const data = await b2bService.getConnections();
      setConnections(data);
    } catch (err) {
      console.error('[PharmacyConnectionsPage] load:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  const handleGenerateCode = async () => {
    if (!pharmacy?.id || !pharmacy?.name) {
      showToast({ message: 'Pharmacy info not loaded.', type: 'error' });
      return;
    }
    setIsGenerating(true);
    try {
      const data = await b2bService.generateConnectionCode(pharmacy.id, pharmacy.name);
      setGeneratedCode(data.code);
      showToast({ message: 'Code generated. Share it with your partner.', type: 'success' });
      await loadConnections();
    } catch (err) {
      console.error('[PharmacyConnectionsPage] generate:', err);
      showToast({ message: 'Failed to generate code. Check API connection.', type: 'error' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyCode = () => { 
    if (!generatedCode) return;
    navigator.clipboard.writeText(generatedCode).catch(() => {});
    showToast({ message: 'Code copied to clipboard.', type: 'success' });
  };

  const handleConnect = async () => {
    const code = connectCode.trim().toUpperCase();
    if (code.length !== 6) {
      showToast({ message: 'Enter the 6-character code.', type: 'error' });
      return;
    }
    if (!pharmacy?.id || !pharmacy?.name) {
      showToast({ message: 'Pharmacy info not loaded.', type: 'error' });
      return;
    }
    setIsConnecting(true);
    try {
      const data = await b2bService.connectByCode(code, pharmacy.id, pharmacy.name);
      setConnectCode('');
      showToast({ message: `Connected to ${data.partner_name}`, type: 'success' });
      await loadConnections();
    } catch (err) {
      console.error('[PharmacyConnectionsPage] connect:', err);
      showToast({ message: err.message || 'Invalid code or already used.', type: 'error' });
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="p-4 pb-8">
      <BackButton className="mb-3" />
      <h1 className="text-lg font-semibold text-neutral-text mb-4">Linked Partners</h1>

      {/* Generate Code */}
      <div className="card p-4 mb-4">
        <h2 className="text-sm font-semibold text-neutral-text mb-1">Generate Link Code</h2>
        <p className="text-xs text-neutral-muted mb-3">
          Share this code with a retailer so they can connect to you.
        </p>

        {generatedCode ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-full bg-neutral-surface rounded-xl py-4 flex items-center justify-center">
              <span className="text-3xl font-mono font-bold tracking-widest text-primary select-all">
                {generatedCode}
              </span>
            </div>
            <div className="flex gap-2 w-full">
              <button
                onClick={handleCopyCode}
                className="flex-1 py-2.5 border border-primary rounded-lg text-sm font-medium text-primary"
              >
                Copy Code
              </button>
              <button
                onClick={() => setGeneratedCode(null)}
                className="py-2.5 px-4 border border-neutral-border rounded-lg text-sm font-medium text-neutral-muted"
              >
                Clear
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={handleGenerateCode}
            disabled={isGenerating}
            className="w-full btn-primary py-3 text-sm disabled:opacity-60"
          >
            {isGenerating ? 'Generating...' : 'Generate Code'}
          </button>
        )}
      </div>

      {/* Connect by Code */}
      <div className="card p-4 mb-4">
        <h2 className="text-sm font-semibold text-neutral-text mb-1">Connect by Code</h2>
        <p className="text-xs text-neutral-muted mb-3">
          Enter the 6-character code from your supplier.
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={connectCode}
            onChange={(e) => setConnectCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="XXXXXX"
            maxLength={6}
            className="input-field text-sm flex-1 font-mono tracking-widest uppercase"
          />
          <button
            onClick={handleConnect}
            disabled={isConnecting || connectCode.trim().length !== 6}
            className="btn-primary px-4 py-2.5 text-sm disabled:opacity-60"
          >
            {isConnecting ? 'Linking...' : 'Link'}
          </button>
        </div>
      </div>

      {/* Auto-share toggle */}
      {connections.length > 0 && (
        <div className="card p-3 mb-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-neutral-text">Auto-share invoices</p>
            <p className="text-[10px] text-neutral-muted">Skip confirmation when saving invoices for linked partners</p>
          </div>
          <button
            onClick={toggleAutoShare}
            className={`relative w-11 h-6 rounded-full transition-colors ${autoShare ? 'bg-primary' : 'bg-neutral-border'}`}
          >
            <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${autoShare ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>
      )}

      {/* Connections list */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">
        Connections ({connections.length})
      </h2>

      {isLoading ? (
        <LoadingSpinner />
      ) : connections.length === 0 ? (
        <div className="card p-4 text-center">
          <p className="text-sm text-neutral-muted">No linked partners yet.</p>
          <p className="text-xs text-neutral-muted mt-1">
            Generate a code or enter one from your partner to get started.
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          {connections.map((conn, idx) => (
            <div
              key={conn.id}
              className={`p-3 ${idx < connections.length - 1 ? 'border-b border-neutral-border/50' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-neutral-text truncate">{conn.partner_name}</p>
                  <p className="text-[10px] text-neutral-muted font-mono mt-0.5">
                    Code: {conn.connection_code}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <RelationshipBadge relationship={conn.relationship} />
                  <StatusBadge status={conn.status} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
