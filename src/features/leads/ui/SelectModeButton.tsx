import Button from '../../../shared/ui/Button';

/** Кнопка «Выбрать» в шапке: включает галочки у строк и карточек. */
export default function SelectModeButton({
  selecting,
  onToggle,
}: {
  selecting: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      size="sm"
      variant={selecting ? 'primary' : 'soft'}
      aria-pressed={selecting}
      onClick={onToggle}
    >
      Выбрать
    </Button>
  );
}
