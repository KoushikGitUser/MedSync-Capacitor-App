import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';

export default function Step4MedicineDb({ onFinish, onBack }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [isSeeding, setIsSeeding] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [seedResult, setSeedResult] = useState(null);
  const [progress, setProgress] = useState(null);

  const handleSeed = async () => {
    setIsSeeding(true);
    setProgress({ loaded: 0, total: 0 });
    try {
      const result = await medicineService.seedFromMasterDB((loaded, total) => {
        setProgress({ loaded, total });
      });
      if (result.alreadySeeded) {
        showToast({ message: t('medicines.seeder.alreadyLoaded'), type: 'info' });
        setSeeded(true);
      } else {
        setSeedResult(result);
        setSeeded(true);
        showToast({
          message: t('medicines.seeder.success', { count: result.medicineCount, batches: 0 }),
          type: 'success',
        });
      }
    } catch {
      // JSON not yet generated — fall back to 55-medicine sample set
      try {
        const fallback = await medicineService.seedSampleData();
        setSeedResult(fallback);
        setSeeded(!fallback.alreadySeeded);
        showToast({
          message: fallback.alreadySeeded
            ? t('medicines.seeder.alreadyLoaded')
            : t('medicines.seeder.success', { count: fallback.medicineCount, batches: fallback.batchCount }),
          type: fallback.alreadySeeded ? 'info' : 'success',
        });
      } catch {
        showToast({ message: t('toast.saveFailed'), type: 'error' });
      }
    } finally {
      setIsSeeding(false);
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="card flex flex-col items-center py-8 px-6">
        {/* Database icon */}
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0v3.75C20.25 16.153 16.556 18 12 18s-8.25-1.847-8.25-4.125v-3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125" />
          </svg>
        </div>

        <h2 className="text-lg font-semibold text-neutral-text mb-2">
          {t('onboarding.step4')}
        </h2>

        <p className="text-sm text-neutral-muted text-center leading-relaxed mb-4">
          {t('onboarding.medicineDatabaseDesc')}
        </p>

        {/* Progress bar — shown while seeding large dataset */}
        {isSeeding && progress && progress.total > 0 && (
          <div className="w-full mb-4">
            <div className="flex justify-between text-xs text-neutral-muted mb-1">
              <span>{t('medicines.seeder.loading')}</span>
              <span>
                {Math.round((progress.loaded / progress.total) * 100)}%
                ({progress.loaded.toLocaleString('en-IN')} / {progress.total.toLocaleString('en-IN')})
              </span>
            </div>
            <div className="w-full bg-neutral-border rounded-full h-2 overflow-hidden">
              <div
                className="bg-primary h-2 rounded-full transition-all duration-300"
                style={{ width: `${Math.round((progress.loaded / progress.total) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Seed button */}
        <button
          onClick={handleSeed}
          disabled={isSeeding || seeded}
          className={`text-sm font-medium px-4 py-2 rounded-lg transition-colors ${
            seeded
              ? 'bg-success/10 text-success cursor-default'
              : 'bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-50'
          }`}
        >
          {isSeeding
            ? t('medicines.seeder.loading')
            : seeded
              ? `${seedResult?.medicineCount} ${t('medicines.seeder.loaded')}`
              : t('medicines.seeder.loadButton')}
        </button>
      </div>

      {/* Navigation buttons */}
      <div className="flex gap-3">
        <button onClick={onBack} className="btn-outline flex-1">
          {t('onboarding.previous')}
        </button>
        <button onClick={onFinish} className="btn-primary flex-1">
          {t('onboarding.finish')}
        </button>
      </div>
    </div>
  );
}
