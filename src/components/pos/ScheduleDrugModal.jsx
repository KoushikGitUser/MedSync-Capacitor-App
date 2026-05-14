import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import salesService from '@/services/sales.service';

export default function ScheduleDrugModal({ isOpen, onConfirm, onCancel, initialInfo }) {
  const { t } = useTranslation();
  const [prescriberName, setPrescriberName] = useState(initialInfo?.prescriberName || '');
  const [prescriberAddress, setPrescriberAddress] = useState(initialInfo?.prescriberAddress || '');
  const [prescriberRegNo, setPrescriberRegNo] = useState(initialInfo?.prescriberRegNo || '');
  const [patientName, setPatientName] = useState(initialInfo?.patientName || '');
  const [patientAddress, setPatientAddress] = useState(initialInfo?.patientAddress || '');
  const [recentDoctors, setRecentDoctors] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    salesService.getRecentPrescribers().then(setRecentDoctors).catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const isValid = prescriberName.trim() && prescriberRegNo.trim() && patientName.trim();

  const handleConfirm = () => {
    if (!isValid) return;
    onConfirm({
      prescriberName: prescriberName.trim(),
      prescriberAddress: prescriberAddress.trim(),
      prescriberRegNo: prescriberRegNo.trim(),
      patientName: patientName.trim(),
      patientAddress: patientAddress.trim(),
    });
  };

  const applyDoctor = (doctor) => {
    setPrescriberName(doctor.prescriber_name);
    setPrescriberAddress(doctor.prescriber_address || '');
    setPrescriberRegNo(doctor.prescriber_reg_no || '');
    setShowSuggestions(false);
  };

  const filteredSuggestions = prescriberName.trim()
    ? recentDoctors.filter((d) =>
        d.prescriber_name.toLowerCase().includes(prescriberName.toLowerCase())
      )
    : recentDoctors;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl w-full max-w-sm p-5 flex flex-col gap-3">
        <h3 className="text-base font-semibold text-neutral-text">
          {t('pos.scheduleDrugTitle')}
        </h3>

        <div className="flex flex-col gap-2">
          <div className="relative">
            <label className="block text-xs font-medium text-neutral-text mb-0.5">
              {t('pos.prescriberName')} <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={prescriberName}
              onChange={(e) => { setPrescriberName(e.target.value); setShowSuggestions(true); }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              className="input-field text-sm"
              autoFocus
            />
            {showSuggestions && filteredSuggestions.length > 0 && (
              <div className="absolute z-10 w-full mt-0.5 bg-white border border-neutral-border rounded-lg shadow-lg overflow-hidden">
                {filteredSuggestions.map((doctor, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onMouseDown={() => applyDoctor(doctor)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-neutral-surface border-b border-neutral-border/50 last:border-0"
                  >
                    <p className="font-medium text-neutral-text">{doctor.prescriber_name}</p>
                    {doctor.prescriber_address && (
                      <p className="text-neutral-muted truncate">{doctor.prescriber_address}</p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-0.5">
              {t('pos.prescriberRegNo')} <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={prescriberRegNo}
              onChange={(e) => setPrescriberRegNo(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-0.5">
              {t('pos.prescriberAddress')}
            </label>
            <input
              type="text"
              value={prescriberAddress}
              onChange={(e) => setPrescriberAddress(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-0.5">
              {t('pos.patientName')} <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-0.5">
              {t('pos.patientAddress')}
            </label>
            <input
              type="text"
              value={patientAddress}
              onChange={(e) => setPatientAddress(e.target.value)}
              className="input-field text-sm"
            />
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 text-sm font-medium py-2 rounded-lg border border-neutral-border text-neutral-text hover:bg-neutral-surface"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!isValid}
            className="flex-1 btn-primary text-sm font-medium py-2 disabled:opacity-50"
          >
            {t('common.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
