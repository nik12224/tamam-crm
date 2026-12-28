import { useLayoutEffect } from 'react';
import { Link } from 'react-router';
import { useLeads } from '../features/leads/queries';
import { useFunnelState } from '../features/stages/queries';
import StagesEditor from '../features/stages/ui/StagesEditor';
import s from '../features/stages/ui/Stages.module.scss';
import Icon from '../shared/ui/Icon';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import PageHeader from '../shared/ui/PageHeader';

/** «Стадии воронки»: названия, порядок, цвета и свои стадии. Вход с «Воронки» и из «Настроек». */
export default function StagesPage() {
  const leads = useLeads();
  const funnel = useFunnelState();
  // из «Настроек» сюда приходят с прокрученной страницы, а воронка видна только сверху
  useLayoutEffect(() => {
    scrollTo(0, 0);
  }, []);
  const error = leads.error ?? funnel.error;
  return (
    <>
      <PageHeader title="Стадии воронки" search={false} />
      <Link to="/board" className={s.Stages__back}>
        <Icon name="back" size={18} />
        Воронка
      </Link>
      {leads.data && funnel.data ? (
        <StagesEditor saved={funnel.data} leads={leads.data} />
      ) : error ? (
        <Message
          title="Не получилось загрузить стадии"
          action={{
            label: 'Повторить',
            onClick: () => void Promise.all([leads.refetch(), funnel.refetch()]),
          }}
        >
          {error.message}
        </Message>
      ) : (
        <Loading />
      )}
    </>
  );
}
