import { useState, type FormEvent } from 'react';
import { PROJECT_LIMITS } from '../../../server/config/project';
import type { TPayPlan } from '../../../server/domain/project';
import {
  PROJECT_TEMPLATES,
  TEMPLATE_STAGES,
  type TProjectTemplate,
} from '../../../server/domain/projectTemplates';
import type { TLeadDto } from '../../../shared/api/types';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { parseAmount } from '../../board/money';
import { useLeads } from '../../leads/queries';
import { useFunnel } from '../../stages/queries';
import { stageName } from '../../../shared/config/stages';
import { closeProjectForm, useProjectForm, type IProjectFormState } from '../formStore';
import { currentStage, rubles } from '../model';
import { useCreateProject, useProjects } from '../queries';
import { useOpenProject } from '../useOpenProject';
import AmountInput from './AmountInput';
import s from './Form.module.scss';

const TEMPLATE_LABELS: Record<TProjectTemplate, string> = {
  bot: 'Бот',
  site: 'Сайт',
  custom: 'Свой',
};
/** Проект обычно заводят, когда уже договорились: стоим на предоплате. */
const DEFAULT_START = 1;

/** Окно «Новый проект». После перехода лида в «Ждём оплату» спрашивает «Создать проект?». */
export default function ProjectDialog() {
  const form = useProjectForm();
  const leads = useLeads();
  const { data, isSuccess } = useProjects();
  const lead = leads.data?.find((l) => l.id === form?.leadId) ?? null;
  // спрашиваем сами только один раз: идущий проект у этого лида уже есть, значит, вопрос лишний
  const known = data.items.some((p) => p.leadId === form?.leadId && currentStage(p));
  const open = form !== null && (!form.ask || (isSuccess && !known && lead !== null));
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && closeProjectForm()}
      title={form?.ask ? 'Создать проект?' : 'Новый проект'}
    >
      {form && open && <ProjectForm key={form.leadId} form={form} lead={lead} />}
    </Modal>
  );
}

function ProjectForm({ form, lead }: { form: IProjectFormState; lead: TLeadDto | null }) {
  const create = useCreateProject();
  const funnel = useFunnel();
  const { open } = useOpenProject();
  const [name, setName] = useState(lead?.name ?? '');
  const [client, setClient] = useState('');
  const [what, setWhat] = useState('');
  const [template, setTemplate] = useState<TProjectTemplate>('bot');
  const [total, setTotal] = useState(() => (lead ? parseAmount(lead.amount) : 0));
  const [payPlan, setPayPlan] = useState<TPayPlan>('half');
  const [firstPaid, setFirstPaid] = useState(false);
  const [startAt, setStartAt] = useState(DEFAULT_START);
  const [due, setDue] = useState('');
  const [tried, setTried] = useState(false);

  const stages = TEMPLATE_STAGES[template];
  const first = payPlan === 'half' ? Math.ceil(total / 2) : total;
  const noName = tried && !name.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!name.trim() || create.isPending) return;
    create.mutate(
      {
        name: name.trim(),
        client: client.trim(),
        what: what.trim(),
        template,
        total,
        payPlan,
        firstPaid: firstPaid && total > 0,
        startAt,
        due,
        leadId: lead?.id ?? null,
      },
      {
        onSuccess: ({ project }) => {
          closeProjectForm();
          if (project) open(project.id);
        },
      },
    );
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      {form.ask && (
        <p className={s.Form__hint}>
          Лид на стадии «{stageName('paid', funnel)}». Отметите первую оплату, и он перейдёт в
          «Клиенты». В проекте будут этапы, задачи и деньги по этому заказу.
        </p>
      )}
      <label className={s.Form__field}>
        <span>Название проекта</span>
        <input
          className={ui.Button__input}
          maxLength={PROJECT_LIMITS.TITLE}
          autoComplete="off"
          placeholder="Например, Кофейня «Зерно»"
          aria-invalid={noName || undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {noName && <span className={ui.Button__err}>Укажите название</span>}
      </label>
      <div className={s.Form__row}>
        <label className={s.Form__field}>
          <span>Как зовут клиента</span>
          <input
            className={ui.Button__input}
            maxLength={PROJECT_LIMITS.CLIENT}
            autoComplete="off"
            placeholder="Имя"
            value={client}
            onChange={(e) => setClient(e.target.value)}
          />
        </label>
        <label className={s.Form__field}>
          <span>Что делаем</span>
          <input
            className={ui.Button__input}
            maxLength={PROJECT_LIMITS.TITLE}
            autoComplete="off"
            placeholder="Бот в WhatsApp"
            value={what}
            onChange={(e) => setWhat(e.target.value)}
          />
        </label>
      </div>
      <div className={s.Form__field}>
        <span>Этапы по заготовке (потом можно поменять)</span>
        <div className={s.Form__chips}>
          {PROJECT_TEMPLATES.map((t) => (
            <button
              key={t}
              type="button"
              className={ui.Button__chip}
              aria-pressed={template === t}
              onClick={() => {
                setTemplate(t);
                setStartAt((n) => Math.min(n, TEMPLATE_STAGES[t].length - 1));
              }}
            >
              {TEMPLATE_LABELS[t]} · {TEMPLATE_STAGES[t].length}
            </button>
          ))}
        </div>
      </div>
      <label className={s.Form__field}>
        <span>На каком этапе сейчас</span>
        <select
          className={ui.Button__input}
          value={startAt}
          onChange={(e) => setStartAt(Number(e.target.value))}
        >
          {stages.map((x, i) => (
            <option key={x.title} value={i}>
              {i + 1}. {x.title}
            </option>
          ))}
        </select>
      </label>
      <div className={s.Form__row}>
        <div className={s.Form__field}>
          <span>Сумма, ₽</span>
          <AmountInput value={total} onChange={setTotal} />
        </div>
        <label className={s.Form__field}>
          <span>Срок сдачи (по желанию)</span>
          <input
            type="date"
            className={ui.Button__input}
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
      </div>
      {total > 0 && (
        <div className={s.Form__field}>
          <span>Как платит</span>
          <div className={s.Form__chips}>
            <button
              type="button"
              className={ui.Button__chip}
              aria-pressed={payPlan === 'half'}
              onClick={() => setPayPlan('half')}
            >
              Половина сейчас, половина до запуска
            </button>
            <button
              type="button"
              className={ui.Button__chip}
              aria-pressed={payPlan === 'full'}
              onClick={() => setPayPlan('full')}
            >
              Всё сразу
            </button>
          </div>
          <label className={s.Form__check}>
            <input
              type="checkbox"
              checked={firstPaid}
              onChange={(e) => setFirstPaid(e.target.checked)}
            />
            {rubles(first)} уже получил
          </label>
        </div>
      )}
      <div className={s.Form__actions}>
        <Button variant="soft" onClick={closeProjectForm}>
          {form.ask ? 'Без проекта' : 'Отмена'}
        </Button>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Создать проект
        </Button>
      </div>
    </form>
  );
}
