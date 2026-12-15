import { Link } from 'react-router';
import { EXTRA_NAV, NAV } from '../app/layout/nav';
import Icon from '../shared/ui/Icon';
import PageHeader from '../shared/ui/PageHeader';
import s from './Stub.module.scss';

/** Телефон: разделы, которых нет в нижней панели. */
export default function MorePage() {
  return (
    <>
      <PageHeader title="Ещё" />
      {[...NAV.filter((n) => n.to === '/leads' || n.to === '/sites'), ...EXTRA_NAV].map((n) => (
        <Link key={n.to} to={n.to} className={s.Stub__row}>
          <Icon name={n.icon} />
          <b>{n.label}</b>
        </Link>
      ))}
    </>
  );
}
