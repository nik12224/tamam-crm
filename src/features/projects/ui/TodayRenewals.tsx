import { useState } from 'react';
import { useOpenProject } from '../useOpenProject';
import { useDueRenewals } from '../useRenewals';
import RenewalDialog, { type IRenewalDraft } from './RenewalDialog';
import RenewalList from './RenewalList';

/** «Сегодня»: что пора продлевать. Нажатие открывает проект на вкладке «Продления». */
export default function TodayRenewals({ q }: { q: string }) {
  const rows = useDueRenewals(q);
  const { open } = useOpenProject();
  const [draft, setDraft] = useState<IRenewalDraft | null>(null);
  return (
    <>
      <RenewalList
        title="Продлить"
        rows={rows}
        onOpen={({ renewal, project }) =>
          project ? open(project.id, 'renewals') : setDraft({ renewal })
        }
      />
      <RenewalDialog draft={draft} onClose={() => setDraft(null)} />
    </>
  );
}
