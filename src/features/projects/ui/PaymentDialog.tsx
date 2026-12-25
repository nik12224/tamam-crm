import { useState, type FormEvent } from 'react';
import { PROJECT_LIMITS } from '../../../server/config/project';
import { currentStage, type IPayment, type IProject } from '../../../server/domain/project';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { useCreatePayment, useDeletePayment, usePatchPayment } from '../queries';
import AmountInput from './AmountInput';
import s from './Form.module.scss';

interface IPaymentDialogProps {
  project: IProject;
  /** Оплата, 'new' или null: окно закрыто. */
  payment: IPayment | 'new' | null;
  onClose: () => void;
}

/** Окно оплаты: за что, сколько, на каком этапе, получена ли. */
export default function PaymentDialog({ project, payment, onClose }: IPaymentDialogProps) {
  return (
    <Modal
      open={payment !== null}
      onOpenChange={(o) => !o && onClose()}
      title={payment === 'new' ? 'Новая оплата' : 'Оплата'}
      size="sm"
    >
      {payment && (
        <PaymentForm
          project={project}
          payment={payment === 'new' ? null : payment}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

function PaymentForm({
  project,
  payment,
  onClose,
}: {
  project: IProject;
  payment: IPayment | null;
  onClose: () => void;
}) {
  const create = useCreatePayment();
  const patch = usePatchPayment();
  const remove = useDeletePayment();
  const [title, setTitle] = useState(payment?.title ?? '');
  const [amount, setAmount] = useState(payment?.amount ?? 0);
  const [stageId, setStageId] = useState(
    payment?.stageId ?? currentStage(project)?.id ?? project.stages.at(-1)?.id ?? '',
  );
  const [paid, setPaid] = useState(payment ? payment.paidAt !== null : false);
  const [tried, setTried] = useState(false);
  const bad = !title.trim() || amount <= 0;
  const busy = create.isPending || patch.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (bad || busy) return;
    const input = { title: title.trim(), amount, stageId: stageId || null, paid };
    if (payment) patch.mutate({ id: payment.id, patch: input }, { onSuccess: onClose });
    else create.mutate({ id: project.id, input }, { onSuccess: onClose });
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      <label className={s.Form__field}>
        <span>За что</span>
        <input
          className={ui.Button__input}
          maxLength={PROJECT_LIMITS.TITLE}
          placeholder="Например, доработка"
          aria-invalid={(tried && !title.trim()) || undefined}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <div className={s.Form__field}>
        <span>Сумма, ₽</span>
        <AmountInput value={amount} onChange={setAmount} invalid={tried && amount <= 0} />
      </div>
      <label className={s.Form__field}>
        <span>На каком этапе платит</span>
        <select
          className={ui.Button__input}
          value={stageId}
          onChange={(e) => setStageId(e.target.value)}
        >
          {project.stages.map((x, i) => (
            <option key={x.id} value={x.id}>
              {i + 1}. {x.title}
            </option>
          ))}
        </select>
      </label>
      <label className={s.Form__check}>
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
        Деньги пришли
      </label>
      {tried && bad && <span className={ui.Button__err}>Укажите, за что оплата, и сумму</span>}
      <div className={s.Form__actions}>
        {payment && (
          <Button
            className={s.Form__left}
            variant="danger"
            loading={remove.isPending}
            onClick={() => remove.mutate(payment.id, { onSuccess: onClose })}
          >
            Удалить
          </Button>
        )}
        <Button type="submit" variant="primary" loading={busy}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}
