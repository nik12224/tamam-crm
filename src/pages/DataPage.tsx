import ExportCard from '../features/data/ExportCard';
import ImportCard from '../features/data/ImportCard';
import WaModeCard from '../features/data/WaModeCard';
import PageHeader from '../shared/ui/PageHeader';
import s from './DataPage.module.scss';

/** Данные: резервная копия и перенос. Экспорт и импорт совместимы со старой CRM. */
export default function DataPage() {
  return (
    <>
      <PageHeader title="Данные" sub="Экспорт, импорт и настройки" search={false} />
      <div className={s.DataPage__grid}>
        <ExportCard />
        <ImportCard />
        <WaModeCard />
      </div>
    </>
  );
}
