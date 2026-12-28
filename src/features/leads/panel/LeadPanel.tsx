import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { useState } from 'react';
import { useLeads, usePatchLead } from '../queries';
import { initials } from '../step';
import { useOpenLead } from '../useOpenLead';
import { useFunnel } from '../../stages/queries';
import { useSites } from '../../sites/queries';
import {
  activeStages,
  CLIENT_LABEL,
  closedStages,
  stageMeta,
  type IFunnelStage,
} from '../../../shared/config/stages';
import { MOBILE_MAX_WIDTH } from '../../../shared/config/ui';
import { useMediaQuery } from '../../../shared/lib/useMediaQuery';
import { dayMonth, isoOf } from '../../../shared/lib/date';
import { formatPhone } from '../../../shared/lib/phone';
import { instagramHref, telegramHref } from '../../../shared/lib/links';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { toast } from '../../../shared/ui/toast';
import CopyButton from '../ui/CopyButton';
import LeadEditDialog from '../ui/LeadEditDialog';
import ChannelButton from '../ui/ChannelButton';
import PopSheet from '../../../shared/ui/PopSheet';
import WaButton from '../ui/WaButton';
import LeadProjectLink from '../../projects/ui/LeadProjectLink';
import DemoOpenedNote from '../../demo/DemoOpenedNote';
import AdviceBlock from '../../advice/AdviceBlock';
import AboutTab from './AboutTab';
import AiFoundNotice from './AiFoundNotice';
import PanelContent from './PanelContent';
import HistoryTab from './HistoryTab';
import NextStepBlock from './NextStepBlock';
import PinnedDone from './PinnedDone';
import SitesTab from './SitesTab';
import s from './LeadPanel.module.scss';

/** Карточка лида: панель справа поверх экрана, открывается по ?lead=id. */
export default function LeadPanel() {
  const { openId, close } = useOpenLead();
  const { data, isPending } = useLeads();
  const { data: sites } = useSites();
  const patch = usePatchLead();
  const funnel = useFunnel();
  const active = activeStages(funnel);
  const closed = closedStages(funnel);
  const [editing, setEditing] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [stageOpen, setStageOpen] = useState(false);
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const lead = openId ? data?.find((l) => l.id === openId) : undefined;
  const closedNow = closed.find((st) => st.key === lead?.stage);
  const closedTitle = closed.map((st) => st.name).join(' или ');
  const sitesCount = (sites ?? []).filter((x) => x.leadId === openId).length;
  const tg = lead ? telegramHref(lead.links) : null;
  const ig = lead ? instagramHref(lead.links) : null;
  const move = (stage: string) => {
    if (!lead) return;
    if (lead.stage !== stage) patch.mutate({ id: lead.id, patch: { stage } });
    else if (lead.client) toast.show('Оплата уже получена. Снять отметку можно в проекте');
  };

  // клиент стоит на той же ступени, что и «Ждём оплату», только деньги уже пришли
  const stepName = (st: IFunnelStage) =>
    st.key === 'paid' && lead?.client ? CLIENT_LABEL : st.name;

  return (
    <Dialog.Root open={!!openId} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.LeadPanel__overlay} data-glass-skip />
        <PanelContent
          className={s.LeadPanel__panel}
          aria-describedby={undefined}
          // Esc внутри поля ввода отменяет правку поля, карточку при этом не закрываем
          onEscapeKeyDown={(e) => {
            // свайп вниз шлёт Esc с самого документа: у него нет closest
            if (e.target instanceof Element && e.target.closest('input, textarea'))
              e.preventDefault();
          }}
        >
          {!lead ? (
            <>
              <Dialog.Title className={s.LeadPanel__sr}>Карточка лида</Dialog.Title>
              <div className={s.LeadPanel__pad}>
                {isPending ? (
                  <p className={s.LeadPanel__muted}>Загружаю…</p>
                ) : (
                  <p className={s.LeadPanel__muted}>Лид не найден: возможно, его удалили.</p>
                )}
                <Button onClick={close}>Закрыть</Button>
              </div>
            </>
          ) : (
            <>
              <div className={s.LeadPanel__head}>
                <span className={s.LeadPanel__avatar} aria-hidden="true">
                  {initials(lead.name)}
                </span>
                <div className={s.LeadPanel__headText}>
                  <Dialog.Title>{lead.name || 'Без имени'}</Dialog.Title>
                  <div className={s.LeadPanel__muted}>
                    {[
                      lead.city,
                      lead.niche,
                      lead.created && `в CRM с ${dayMonth(isoOf(new Date(lead.created)))}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Button
                  icon
                  variant="soft"
                  aria-label="Изменить лида"
                  title="Изменить лида"
                  onClick={() => setEditing(true)}
                >
                  <Icon name="edit" size={18} />
                </Button>
                <LeadEditDialog lead={lead} open={editing} onOpenChange={setEditing} />
                <Dialog.Close asChild>
                  <Button icon variant="soft" aria-label="Закрыть карточку">
                    <Icon name="close" size={18} />
                  </Button>
                </Dialog.Close>
              </div>

              <AiFoundNotice lead={lead} />

              {phone ? (
                // телефон: стадия одной кнопкой, список открывается листом снизу
                <div className={s.LeadPanel__stagePick}>
                  <PopSheet
                    open={stageOpen}
                    onOpenChange={setStageOpen}
                    title="Стадия"
                    trigger={
                      <button
                        type="button"
                        className={s.LeadPanel__stageBtn}
                        aria-label={`Стадия: ${stageMeta(lead, funnel).label}. Изменить`}
                      >
                        <i style={{ background: stageMeta(lead, funnel).color }} />
                        {stageMeta(lead, funnel).label}
                        <Icon name="down" size={16} />
                      </button>
                    }
                  >
                    {funnel.map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        className={s.LeadPanel__popItem}
                        aria-current={lead.stage === st.key || undefined}
                        onClick={() => {
                          setStageOpen(false);
                          move(st.key);
                        }}
                      >
                        <i style={{ background: st.color }} />
                        {stepName(st)}
                        {lead.stage === st.key && <Icon name="check" size={16} />}
                      </button>
                    ))}
                  </PopSheet>
                </div>
              ) : (
                <div className={s.LeadPanel__stages} role="group" aria-label="Стадия">
                  {active.map((st, i) => {
                    const cur = active.findIndex((x) => x.key === lead.stage);
                    return (
                      <button
                        key={st.key}
                        type="button"
                        aria-pressed={lead.stage === st.key}
                        data-past={cur > i}
                        onClick={() => move(st.key)}
                        title={stepName(st)}
                      >
                        {stepName(st)}
                      </button>
                    );
                  })}
                  <PopSheet
                    open={moreOpen}
                    onOpenChange={setMoreOpen}
                    title={closedTitle}
                    className={s.LeadPanel__pop}
                    trigger={
                      <button
                        type="button"
                        className={s.LeadPanel__more}
                        aria-label={closedTitle}
                        data-on={!!closedNow}
                      >
                        {closedNow ? closedNow.name : <Icon name="more" size={16} />}
                      </button>
                    }
                  >
                    {closed.map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        className={s.LeadPanel__popItem}
                        onClick={() => {
                          setMoreOpen(false);
                          move(st.key);
                        }}
                      >
                        <i style={{ background: st.color }} />
                        {st.name}
                      </button>
                    ))}
                  </PopSheet>
                </div>
              )}

              <div className={s.LeadPanel__contacts}>
                <strong>
                  {formatPhone(lead.phones.main || lead.phones.wa) || 'Телефон не указан'}
                </strong>
                {/* на телефоне WhatsApp и «Позвонить» закреплены внизу карточки (PinnedDone) */}
                {!phone && <WaButton wa={lead.phones.wa} size="md" label="WhatsApp" />}
                {!phone && lead.phones.main ? (
                  <a className={`${ui.Button__btn}`} href={`tel:+${lead.phones.main}`}>
                    <Icon name="phone" size={16} />
                    Позвонить
                  </a>
                ) : null}
                {tg && <ChannelButton channel="telegram" href={tg} size="md" label="Telegram" />}
                {ig && <ChannelButton channel="instagram" href={ig} size="md" label="Instagram" />}
                <CopyButton
                  text={lead.phones.wa}
                  title="Скопировать номер WhatsApp"
                  size="md"
                  done="Номер WhatsApp скопирован"
                />
              </div>

              <div className={s.LeadPanel__scroll}>
                <DemoOpenedNote leadId={lead.id} />
                <NextStepBlock key={lead.id} lead={lead} />
                <LeadProjectLink lead={lead} />
                <AdviceBlock key={`advice-${lead.id}`} lead={lead} />
                <Tabs.Root defaultValue="history" className={s.LeadPanel__tabs} key={lead.id}>
                  <Tabs.List className={s.LeadPanel__tabList} aria-label="Разделы карточки">
                    <Tabs.Trigger value="history">История</Tabs.Trigger>
                    <Tabs.Trigger value="about">О клиенте</Tabs.Trigger>
                    <Tabs.Trigger value="sites">
                      Сайты{sitesCount > 0 && <small>{sitesCount}</small>}
                    </Tabs.Trigger>
                  </Tabs.List>
                  <Tabs.Content value="history">
                    <HistoryTab leadId={lead.id} />
                  </Tabs.Content>
                  <Tabs.Content value="about">
                    <AboutTab lead={lead} />
                  </Tabs.Content>
                  <Tabs.Content value="sites">
                    <SitesTab leadId={lead.id} />
                  </Tabs.Content>
                </Tabs.Root>
                <PinnedDone lead={lead} />
              </div>
            </>
          )}
        </PanelContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
