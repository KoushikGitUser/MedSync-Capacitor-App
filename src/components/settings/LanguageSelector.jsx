import { useTranslation } from 'react-i18next';
import useSettingsStore from '@/stores/settingsStore';
import { settingsService } from '@/services/settings.service';
import useToast from '@/hooks/useToast';

/**
 * Inline card with EN / HI toggle for language selection.
 */
export default function LanguageSelector() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const language = useSettingsStore((s) => s.language);

  async function handleSelect(lang) {
    if (lang === language) return;
    try {
      await settingsService.setLanguage(lang);
      showToast({ message: t('settings.languageChanged'), type: 'success' });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  }

  return (
    <div className="card p-4">
      <p className="text-sm font-medium text-neutral-text mb-3">{t('settings.languageTitle')}</p>
      <div className="flex gap-2">
        {[
          { value: 'en', label: t('settings.english') },
          { value: 'hi', label: t('settings.hindi') },
        ].map((opt) => (
          <button
            key={opt.value}
            onClick={() => handleSelect(opt.value)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
              language === opt.value
                ? 'bg-primary text-white border-primary'
                : 'bg-white text-neutral-text border-neutral-border'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
