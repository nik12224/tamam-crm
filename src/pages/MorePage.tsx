import { Link } from 'react-router';
import { NAV } from '../app/layout/nav';
import { Icon } from '../shared/ui/Icon';
import { PageHeader } from '../shared/ui/PageHeader';
import s from './Stub.module.css';

/** Телефон: разделы, которых нет в нижней панели. */
export default function MorePage() {
  return (
    <>
      <PageHeader title="Ещё" />
      {NAV.filter((n) => n.to === '/leads' || n.to === '/sites').map((n) => (
        <Link key={n.to} to={n.to} className={s.row}>
          <Icon name={n.icon} />
          <b>{n.label}</b>
        </Link>
      ))}
    </>
  );
}
