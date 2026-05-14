import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useMedicineDetail from '@/hooks/useMedicineDetail';
import usePermissions from '@/hooks/usePermissions';
import useToast from '@/hooks/useToast';
import { PERMISSIONS } from '@/constants/permissions';
import medicineService from '@/services/medicine.service';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import AlertBadge from '@/components/common/AlertBadge';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import StockSummaryCard from '@/components/medicines/StockSummaryCard';
import BatchListItem from '@/components/medicines/BatchListItem';
import BatchFormModal from '@/components/medicines/BatchFormModal';

export default function MedicineDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const { medicine, batches, stockSummary, isLoading, refresh } = useMedicineDetail(id);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [showDeleteBatch, setShowDeleteBatch] = useState(null);

  const handleDelete = async () => {
    try {
      await medicineService.deleteMedicine(id);
      showToast({ message: t('medicines.deleted'), type: 'success' });
      navigate('/medicines', { replace: true });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const handleDeleteBatch = async () => {
    if (!showDeleteBatch) return;
    try {
      await medicineService.deleteBatch(showDeleteBatch.id);
      showToast({ message: t('medicines.batchDeleted'), type: 'success' });
      setShowDeleteBatch(null);
      refresh();
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const handleEditBatch = (batch) => {
    setEditingBatch(batch);
    setShowBatchModal(true);
  };

  const handleBatchSaved = () => {
    setShowBatchModal(false);
    setEditingBatch(null);
    refresh();
  };

  if (isLoading || !medicine) {
    return (
      <div className="p-4">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-3">
      {/* Back button */}
      <button
        onClick={() => navigate('/medicines')}
        className="flex items-center gap-1 text-sm text-primary font-medium self-start"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t('common.back')}
      </button>

      {/* Medicine header */}
      <div className="card p-4">
        <div className="flex items-start justify-between gap-2 mb-2">
          <h1 className="text-lg font-semibold text-neutral-text">{medicine.name}</h1>
          <AlertBadge scheduleType={medicine.schedule_type} />
        </div>
        {medicine.generic_name && (
          <p className="text-sm text-neutral-muted mb-1">{medicine.generic_name}</p>
        )}
        {medicine.composition && (
          <p className="text-xs text-neutral-muted mb-2">{medicine.composition}</p>
        )}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {medicine.manufacturer && (
            <div>
              <span className="text-neutral-muted">{t('medicines.manufacturer')}</span>
              <p className="text-neutral-text">{medicine.manufacturer}</p>
            </div>
          )}
          <div>
            <span className="text-neutral-muted">{t('medicines.category')}</span>
            <p className="text-neutral-text capitalize">{medicine.category}</p>
          </div>
          <div>
            <span className="text-neutral-muted">{t('medicines.unit')}</span>
            <p className="text-neutral-text capitalize">{medicine.unit}</p>
          </div>
          <div>
            <span className="text-neutral-muted">{t('medicines.packSize')}</span>
            <p className="text-neutral-text">{medicine.pack_size}</p>
          </div>
          <div>
            <span className="text-neutral-muted">{t('medicines.hsnCode')}</span>
            <p className="text-neutral-text">{medicine.hsn_code}</p>
          </div>
          <div>
            <span className="text-neutral-muted">{t('medicines.gstPercent')}</span>
            <p className="text-neutral-text">{medicine.gst_percent}%</p>
          </div>
        </div>
      </div>

      {/* Stock summary */}
      <StockSummaryCard summary={stockSummary} />

      {/* Action buttons */}
      <div className="flex gap-2">
        {can(PERMISSIONS.EDIT_MEDICINE) && (
          <button
            onClick={() => navigate(`/medicines/${id}/edit`)}
            className="btn-primary flex-1 text-sm"
          >
            {t('common.edit')}
          </button>
        )}
        {can(PERMISSIONS.ADD_MEDICINE) && (
          <button
            onClick={() => { setEditingBatch(null); setShowBatchModal(true); }}
            className="flex-1 text-sm font-medium text-primary border border-primary rounded-lg px-3 py-2"
          >
            {t('medicines.addBatch')}
          </button>
        )}
        {can(PERMISSIONS.DELETE_MEDICINE) && (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="text-sm font-medium text-danger border border-danger rounded-lg px-3 py-2"
          >
            {t('common.delete')}
          </button>
        )}
      </div>

      {/* Batch list */}
      <div>
        <h2 className="text-sm font-semibold text-neutral-text mb-2">
          {t('medicines.batches')} ({batches.length})
        </h2>
        {batches.length === 0 ? (
          <p className="text-xs text-neutral-muted">{t('common.noData')}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {batches.map((batch) => (
              <BatchListItem
                key={batch.id}
                batch={batch}
                onEdit={can(PERMISSIONS.EDIT_MEDICINE) ? handleEditBatch : null}
                onDelete={can(PERMISSIONS.DELETE_MEDICINE) ? (b) => setShowDeleteBatch(b) : null}
              />
            ))}
          </div>
        )}
      </div>

      {/* Delete medicine confirm */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title={t('medicines.deleteConfirm')}
        message={t('medicines.deleteConfirmMsg', { name: medicine.name })}
        confirmLabel={t('common.delete')}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
        variant="danger"
      />

      {/* Delete batch confirm */}
      <ConfirmDialog
        isOpen={!!showDeleteBatch}
        title={t('medicines.deleteBatchConfirm')}
        message={t('medicines.deleteBatchConfirmMsg', { batchNo: showDeleteBatch?.batch_no })}
        confirmLabel={t('common.delete')}
        onConfirm={handleDeleteBatch}
        onCancel={() => setShowDeleteBatch(null)}
        variant="danger"
      />

      {/* Batch form modal */}
      <BatchFormModal
        isOpen={showBatchModal}
        onClose={() => { setShowBatchModal(false); setEditingBatch(null); }}
        medicineId={id}
        medicineName={medicine.name}
        medicine={medicine}
        batch={editingBatch}
        onSaved={handleBatchSaved}
      />
    </div>
  );
}
