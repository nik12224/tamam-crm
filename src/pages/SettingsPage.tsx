import AssistantSettings, {
  BrandSettings,
  TouchGoalSettings,
} from '../features/settings/AssistantSettings';
import SetupSettings from '../features/onboarding/SetupSettings';
import AboutSettings from '../features/version/ui/AboutSettings';
import PageHeader from '../shared/ui/PageHeader';
import page from './DataPage.module.scss';

/** Настройки CRM: мастер, бренд, норма касаний, помощник, версия. Пароль и выход в «Профиле». */
export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Настройки" search={false} />
      <div className={page.DataPage__grid}>
        <SetupSettings />
        <BrandSettings />
        <TouchGoalSettings />
        <AssistantSettings />
        <AboutSettings />
      </div>
    </>
  );
}
