import { useEffect } from 'react';
import { useLeads } from '../leads/queries';
import { useSettingsState } from '../settings/queries';
import OnboardingWizard from './OnboardingWizard';
import { openWizardOnce } from './store';

/**
 * Мастер открывается сам только новому человеку: настройка не пройдена и лидов ещё нет.
 * Тем, кто уже работает в CRM, он сам не показывается: его можно открыть из «Настроек».
 */
export default function OnboardingGate() {
  const { settings, ready } = useSettingsState();
  const leads = useLeads();
  const isNew = ready && settings.profile.onboarding === 'new';
  const empty = leads.isSuccess && leads.data.length === 0;

  useEffect(() => {
    if (isNew && empty) openWizardOnce();
  }, [isNew, empty]);

  return <OnboardingWizard />;
}
