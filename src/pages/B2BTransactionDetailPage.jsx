import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import BackButton from '@/components/common/BackButton';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import useToast from '@/hooks/useToast';
import b2bService from '@/services/b2b.service';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';

function StatusBadge({ status }) {
  const map = {
    pending:   'bg-amber-100 text-amber-700',
    approved:  'bg-green-100 text-green-700',
    converted: 'bg-green-100 text-green-700',
    rejected:  'bg-red-100 text-red-700',
  };
  const labels = {
    pending:   'Pending Review',
    approved:  'Approved',
    converted: 'GRN Created',
    rejected:  'Rejected',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${map[status] || map.pending}`}>
      {labels[status] || status}
    </span>
  );
}

export default function B2BTransactionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [transaction, setTransaction] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isApproving, setIsApproving] = useState(false);
  const [showRejectSheet, setShowRejectSheet] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  useEffect(() => {
    b2bService.getTransactionDetail(id).then((detail) => {
      if (detail) {
        setTransaction(detail.transaction);
        setItems(detail.items);
      }
      setIsLoading(false);
    }).catch((err) => {
      console.error('[B2BTransactionDetailPage] load:', err);
      setIsLoading(false);
    });
  }, [id]);

  const handleApprove = async () => {
    setIsApproving(true);
    try {
      const { purchaseId } = await b2bService.approveIncoming(id);
      showToast({ message: 'GRN created successfully', type: 'success' });
      if (purchaseId) {
        navigate(`/purchases/${purchaseId}`, { replace: true });
      } else {
        navigate('/purchases', { replace: true });
      }
    } catch (err) {
      console.error('[B2BTransactionDetailPage] approve:', err);
      showToast({ message: 'Failed to create GRN. Please try again.', type: 'error' });
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      showToast({ message: 'Please enter a reason for rejection.', type: 'error' });
      return;
    }
    setIsRejecting(true);
    try {
      await b2bService.rejectIncoming(id, rejectReason.trim());
      showToast({ message: 'Invoice rejected.', type: 'success' });
      setTransaction((prev) => ({ ...prev, status: 'rejected', rejection_reason: rejectReason.trim() }));
      setShowRejectSheet(false);
    } catch (err) {
      console.error('[B2BTransactionDetailPage] reject:', err);
      showToast({ message: 'Failed to reject. Please try again.', type: 'error' });
    } finally {
      setIsRejecting(false);
    }
  };

  if (isLoading) {
    return <div className="p-4"><LoadingSpinner /></div>;
  }

  if (!transaction) {
    return <div className="p-4 text-neutral-muted text-sm">Transaction not found.</div>;
  }

  const isPending = transaction.status === 'pending';
  const isConverted = transaction.status === 'converted' || transaction.status === 'approved';
  const isRejected = transaction.status === 'rejected';

  return (
    <div className="p-4 pb-32">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-4">Incoming Invoice</h1>

      {/* Header Card */}
      <div className="card p-4 mb-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <p className="text-base font-semibold text-neutral-text">{transaction.source_pharmacy_name}</p>
            {transaction.source_ref_no && (
              <p className="text-xs text-neutral-muted mt-0.5">Invoice #{transaction.source_ref_no}</p>
            )}
          </div>
          <StatusBadge status={transaction.status} />
        </div>
        <div className="flex items-center justify-between">
          <p className="text-xs text-neutral-muted">{formatDate(transaction.transaction_date)}</p>
          <p className="text-base font-bold font-mono text-neutral-text">
            {formatCurrency(transaction.total_amount)}
          </p>
        </div>
        {transaction.notes && (
          <p className="text-xs text-neutral-muted mt-2 border-t border-neutral-border/50 pt-2">
            {transaction.notes}
          </p>
        )}
      </div>

      {/* Converted link */}
      {isConverted && transaction.converted_ref_id && (
        <button
          onClick={() => navigate(`/purchases/${transaction.converted_ref_id}`)}
          className="w-full card p-3 mb-4 flex items-center justify-between text-sm font-medium text-primary"
        >
          <span>GRN Created — View Purchase</span>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      )}

      {/* Rejected info */}
      {isRejected && transaction.rejection_reason && (
        <div className="card p-3 mb-4 bg-red-50 border border-red-100">
          <p className="text-xs font-medium text-red-700 mb-0.5">Rejection Reason</p>
          <p className="text-sm text-red-800">{transaction.rejection_reason}</p>
        </div>
      )}

      {/* Line Items */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">Items ({items.length})</h2>
      <div className="card overflow-hidden mb-4">
        {items.length === 0 ? (
          <p className="p-3 text-xs text-neutral-muted">No items found.</p>
        ) : (
          items.map((item, idx) => (
            <div
              key={item.id}
              className={`p-3 ${idx < items.length - 1 ? 'border-b border-neutral-border/50' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-neutral-text truncate">{item.medicine_name}</p>
                  <div className="flex flex-wrap gap-x-3 mt-0.5">
                    {item.batch_no && (
                      <p className="text-[10px] text-neutral-muted">Batch: {item.batch_no}</p>
                    )}
                    {item.expiry_date && (
                      <p className="text-[10px] text-neutral-muted">Exp: {formatDate(item.expiry_date)}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 mt-0.5">
                    <p className="text-[10px] text-neutral-muted">
                      Qty: {item.qty}{item.free_qty > 0 ? ` + ${item.free_qty} free` : ''}
                    </p>
                    <p className="text-[10px] text-neutral-muted">
                      Rate: {formatCurrency(item.rate)}
                    </p>
                    {item.gst_percent > 0 && (
                      <p className="text-[10px] text-neutral-muted">GST: {item.gst_percent}%</p>
                    )}
                  </div>
                </div>
                <p className="text-xs font-mono font-semibold text-neutral-text shrink-0">
                  {formatCurrency(item.total_amount)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Action Buttons — only when pending */}
      {isPending && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-neutral-border flex gap-3">
          <button
            onClick={() => setShowRejectSheet(true)}
            className="flex-1 py-3 border border-red-400 rounded-lg text-sm font-medium text-red-600 bg-white"
          >
            Reject
          </button>
          <button
            onClick={handleApprove}
            disabled={isApproving}
            className="flex-1 py-3 bg-success text-white rounded-lg text-sm font-semibold disabled:opacity-60"
          >
            {isApproving ? 'Creating GRN...' : 'Approve & Create GRN'}
          </button>
        </div>
      )}

      {/* Reject Bottom Sheet */}
      {showRejectSheet && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowRejectSheet(false)} />
          <div className="relative bg-white rounded-t-2xl p-5 pb-safe-bottom">
            <h3 className="text-base font-semibold text-neutral-text mb-3">Reject Invoice</h3>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              Reason <span className="text-danger">*</span>
            </label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="e.g. Wrong items, price mismatch..."
              className="input-field text-sm w-full resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => setShowRejectSheet(false)}
                className="flex-1 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={isRejecting}
                className="flex-1 py-3 bg-danger text-white rounded-lg text-sm font-semibold disabled:opacity-60"
              >
                {isRejecting ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
