import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import useToast from '@/hooks/useToast';
import authService from '@/services/auth.service';
import OnboardingStepper from '@/components/onboarding/OnboardingStepper';
import Step1PharmacyDetails from '@/components/onboarding/Step1PharmacyDetails';
import Step2DeviceSetup from '@/components/onboarding/Step2DeviceSetup';
import Step3PrinterSetup from '@/components/onboarding/Step3PrinterSetup';
import Step4MedicineDb from '@/components/onboarding/Step4MedicineDb';

const STEPS = ['step1', 'step2', 'step3', 'step4'];

export default function OnboardingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const login = useAuthStore((s) => s.login);
  const setOnboarded = useAuthStore((s) => s.setOnboarded);
  const setShowPinSetup = useAuthStore((s) => s.setShowPinSetup);
  const loadPharmacy = usePharmacyStore((s) => s.loadPharmacy);

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    // Step 1
    pharmacyName: '',
    ownerName: '',
    phone: '',
    password: '',
    confirmPassword: '',
    drugLicenseNo: '',
    gstin: '',
    state: '',
    stateCode: '',
    city: '',
    address: '',
    pincode: '',
    entityType: 'retailer',
    // Step 2
    deviceId: '',
  });

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const goToStep = (step) => {
    setCurrentStep(step);
    window.scrollTo(0, 0);
  };

  const handleFinish = async () => {
    setIsSubmitting(true);
    try {
      const { pharmacy, user } = await authService.completeOnboarding(
        {
          pharmacyName: formData.pharmacyName,
          drugLicenseNo: formData.drugLicenseNo,
          gstin: formData.gstin,
          state: formData.state,
          stateCode: formData.stateCode,
          city: formData.city,
          address: formData.address,
          pincode: formData.pincode,
          entityType: formData.entityType || 'retailer',
        },
        {
          name: formData.ownerName,
          phone: formData.phone,
          password: formData.password,
        }
      );

      login(user);
      setOnboarded(true);
      loadPharmacy(pharmacy);
      setShowPinSetup(true);

      showToast({ message: t('onboarding.setupComplete') || 'Pharmacy setup complete!', type: 'success' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('[OnboardingPage] Setup failed:', err);
      showToast({ message: t('onboarding.setupFailed') || 'Setup failed. Please try again.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepLabels = STEPS.map((key) => t(`onboarding.${key}`));

  return (
    <div className="min-h-screen bg-neutral-surface">
      <div className="max-w-lg mx-auto p-4">
        <h1 className="text-xl font-semibold text-neutral-text text-center mb-6">
          {t('onboarding.title')}
        </h1>

        <OnboardingStepper steps={stepLabels} currentStep={currentStep} />

        <div className="mt-6">
          {currentStep === 1 && (
            <Step1PharmacyDetails
              data={formData}
              onChange={updateField}
              onNext={() => goToStep(2)}
            />
          )}

          {currentStep === 2 && (
            <Step2DeviceSetup
              data={formData}
              onChange={updateField}
              onNext={() => goToStep(3)}
              onBack={() => goToStep(1)}
            />
          )}

          {currentStep === 3 && (
            <Step3PrinterSetup
              onNext={() => goToStep(4)}
              onBack={() => goToStep(2)}
            />
          )}

          {currentStep === 4 && (
            <Step4MedicineDb
              onFinish={handleFinish}
              onBack={() => goToStep(3)}
              isSubmitting={isSubmitting}
            />
          )}
        </div>
      </div>
    </div>
  );
}
