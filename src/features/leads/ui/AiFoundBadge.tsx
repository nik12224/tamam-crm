import AiSparkle from '../../../shared/ui/AiSparkle';
import s from './AiFoundBadge.module.scss';

/** Маленькая метка в строке лида: его нашла нейросеть, данные надо проверить. */
export default function AiFoundBadge() {
  return (
    <span className={s.AiFoundBadge} title="Найден нейросетью: проверьте данные">
      <AiSparkle size={12} />
      Проверить
    </span>
  );
}
