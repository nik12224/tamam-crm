import HelperSetup from '../features/advice/HelperSetup';
import SetupBanner from '../features/onboarding/SetupBanner';
import ConnectWizard from '../features/ai/ui/ConnectWizard';
import TokenList from '../features/ai/ui/TokenList';
import PageHeader from '../shared/ui/PageHeader';
import page from './DataPage.module.scss';

/** Нейросети: подключить по шагам, список подключённых, журнал действий, помощник «Совета». */
export default function AiPage() {
  return (
    <>
      <PageHeader title="Нейросети" sub="Подключите ChatGPT, Claude или другую" search={false} />
      <div className={page.DataPage__grid}>
        <SetupBanner />
        <ConnectWizard />
        <TokenList />
        <HelperSetup />
      </div>
    </>
  );
}
