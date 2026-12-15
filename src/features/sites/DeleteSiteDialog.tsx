import type { SiteDto } from '../../shared/api/types';
import Button from '../../shared/ui/Button';
import Modal from '../../shared/ui/Modal';
import { toast } from '../../shared/ui/toast';
import { useDeleteSite } from './queries';
import s from './DeleteSiteDialog.module.scss';

interface IDeleteSiteDialogProps {
  site: SiteDto | null;
  onClose: () => void;
}

/** Подтверждение удаления сайта: вернуть его нельзя, лид при этом остаётся. */
export default function DeleteSiteDialog({ site, onClose }: IDeleteSiteDialogProps) {
  const del = useDeleteSite();
  return (
    <Modal
      open={site !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Удалить сайт?"
      size="sm"
    >
      {site && (
        <div className={s.DeleteSiteDialog__box}>
          <p className={s.DeleteSiteDialog__text}>
            «{site.title || 'Без названия'}» удалится насовсем, вернуть нельзя. Лид, к которому он
            привязан, останется.
          </p>
          <div className={s.DeleteSiteDialog__actions}>
            <Button variant="soft" onClick={onClose}>
              Отмена
            </Button>
            <Button
              variant="danger"
              loading={del.isPending}
              onClick={() =>
                del.mutate(site.id, {
                  onSuccess: () => {
                    toast.show('Сайт удалён');
                    onClose();
                  },
                })
              }
            >
              Удалить
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
