import ExportCard from '../features/data/ExportCard';
import ImportCard from '../features/data/ImportCard';
import PageHeader from '../shared/ui/PageHeader';
import s from './DataPage.module.scss';

/** Данные: резервная копия и перенос. Экспорт и импорт совместимы со старой CRM. */
export default function DataPage() {
  return (
    <>
      <PageHeader title="Данные" sub="Экспорт и импорт" search={false} />
      <div className={s.DataPage__grid}>
        <ExportCard />
        <ImportCard />
      </div>
    </>
  );
}
