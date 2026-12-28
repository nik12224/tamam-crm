import AssistantSettings, {
  BrandSettings,
  TouchGoalSettings,
} from '../features/settings/AssistantSettings';
import InviteSettings from '../features/invites/InviteSettings';
import SetupSettings from '../features/onboarding/SetupSettings';
import TelegramSettings from '../features/telegram/TelegramSettings';
import AboutSettings from '../features/version/ui/AboutSettings';
import StagesSettings from '../features/stages/ui/StagesSettings';
import PageHeader from '../shared/ui/PageHeader';
import page from './DataPage.module.scss';

/** Настройки CRM: мастер, бренд, норма касаний, помощник, Telegram, приглашения (у владельца), версия. Пароль и выход в «Профиле». */
export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Настройки" search={false} />
      <div className={page.DataPage__grid}>
        <InviteSettings />
        <SetupSettings />
        <BrandSettings />
        <StagesSettings />
        <TouchGoalSettings />
        <AssistantSettings />
        <TelegramSettings />
        <AboutSettings />
      </div>
    </>
  );
}
