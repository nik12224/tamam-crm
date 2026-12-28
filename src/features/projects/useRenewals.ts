import { useMemo } from 'react';
import { toast } from '../../shared/ui/toast';
import { usePatchRenewal, useExtras, useRenew } from './extrasQueries';
import { useProjects } from './queries';
import { fullDate, isRenewalDue, matchRenewal, renewalRows } from './renewals';

/** Все продления с их проектами. */
export function useRenewalRows(q = '') {
  const { data: extras } = useExtras();
  const { data } = useProjects();
  return useMemo(
    () => renewalRows(extras.renewals, data.items).filter((r) => matchRenewal(r, q)),
    [extras.renewals, data.items, q],
  );
}

/** Что пора продлевать: для «Сегодня», меню и утренней сводки. */
export function useDueRenewals(q = '') {
  const rows = useRenewalRows(q);
  return useMemo(() => rows.filter((r) => isRenewalDue(r.renewal)), [rows]);
}

/** «Продлил»: сервер двигает срок, а нажатие по ошибке можно вернуть. */
export function useRenewAction() {
  const { mutate: patch } = usePatchRenewal();
  const { mutate, isPending, variables } = useRenew((before, after) =>
    toast.show(`${before.title}: продлено до ${fullDate(after.due)}`, {
      label: 'Вернуть',
      run: () => patch({ id: before.id, patch: { due: before.due } }),
    }),
  );
  return { run: mutate, pendingId: isPending ? variables.id : null };
}
