import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';
import { runStressTest } from '@/utils/stress-test';

/**
 * Card for loading sample medicine data and running the offline stress test.
 */
export default function DataSeedCard() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [isSeeding, setIsSeeding] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [stressProgress, setStressProgress] = useState(null);
  const [demoAdded, setDemoAdded] = useState(false);

  const handleSeedMedicines = async () => {
    setIsSeeding(true);
    try {
      const result = await medicineService.seedSampleData();
      if (result.alreadySeeded) {
        showToast({ message: t('medicines.seeder.alreadyLoaded'), type: 'info' });
      } else {
        setSeeded(true);
        showToast({
          message: t('medicines.seeder.success', {
            count: result.medicineCount,
            batches: result.batchCount,
          }),
          type: 'success',
        });
      }
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSeeding(false);
    }
  };

  const handleReseed = async () => {
    setIsSeeding(true);
    try {
      const result = await medicineService.reseedSampleData();
      setSeeded(true);
      showToast({
        message: `Re-seeded: ${result.medicineCount} medicines, ${result.batchCount} batches`,
        type: 'success',
      });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSeeding(false);
    }
  };

  const handleStressTest = async () => {
    setStressProgress({ done: 0, total: 50, message: 'Starting...' });
    try {
      const result = await runStressTest({
        salesCount: 50,
        onProgress: (done, total, message) =>
          setStressProgress({ done, total, message }),
      });
      if (result.success) {
        showToast({
          message: `Stress test passed: ${result.salesCreated} bills in ${(result.durationMs / 1000).toFixed(1)}s`,
          type: 'success',
        });
      } else {
        showToast({
          message: `Stress test: ${result.salesCreated} bills, ${result.errors.length} errors`,
          type: 'warning',
        });
      }
    } catch (err) {
      showToast({ message: `Stress test failed: ${err.message}`, type: 'error' });
    } finally {
      setStressProgress(null);
    }
  };

  return (
    <div className="card p-4">
      <h2 className="text-sm font-semibold text-neutral-text mb-1">
        {t('settings.dataSection')}
      </h2>
      <p className="text-xs text-neutral-muted mb-3">{t('medicines.seeder.description')}</p>

      <button
        onClick={handleSeedMedicines}
        disabled={isSeeding || seeded}
        className={`text-sm font-medium px-4 py-2 rounded-lg w-full mb-2 ${
          seeded
            ? 'bg-success/10 text-success'
            : 'bg-primary/10 text-primary disabled:opacity-50'
        }`}
      >
        {isSeeding
          ? t('medicines.seeder.loading')
          : seeded
          ? t('medicines.seeder.alreadyLoaded')
          : t('medicines.seeder.loadButton')}
      </button>

      <button
        onClick={async () => {
          setIsSeeding(true);
          try {
            const result = await medicineService.addDemoStock();
            setDemoAdded(true);
            showToast({ message: `Added ${result.medicineCount} medicines + ${result.batchCount} batches with stock`, type: 'success' });
          } catch { showToast({ message: t('toast.saveFailed'), type: 'error' }); }
          finally { setIsSeeding(false); }
        }}
        disabled={isSeeding || demoAdded}
        className={`text-sm font-medium px-4 py-2 rounded-lg w-full mb-2 ${demoAdded ? 'bg-success/10 text-success' : 'bg-success/10 text-success disabled:opacity-50'}`}
      >
        {isSeeding ? 'Loading...' : demoAdded ? 'Demo stock added' : 'Add Demo Stock (keeps existing data)'}
      </button>

      <button
        onClick={handleReseed}
        disabled={isSeeding}
        className="text-xs font-medium px-4 py-2 rounded-lg w-full mb-2 bg-warning/10 text-warning disabled:opacity-50"
      >
        {isSeeding ? t('medicines.seeder.loading') : 'Re-seed Sample Data (clears existing)'}
      </button>

      {/* Stress test — visible in all builds for QA */}
      <button
        onClick={handleStressTest}
        disabled={!!stressProgress}
        className="text-xs font-medium px-4 py-2 rounded-lg w-full bg-neutral-surface text-neutral-muted disabled:opacity-50"
      >
        {stressProgress
          ? `${stressProgress.message} (${stressProgress.done}/${stressProgress.total})`
          : 'Run Offline Stress Test (50 bills)'}
      </button>
    </div>
  );
}
