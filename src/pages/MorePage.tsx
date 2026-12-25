import { Link } from 'react-router';
import { useMe } from '../features/auth/queries';
import { EXTRA_NAV, NAV, TABS } from '../app/layout/nav';
import Icon from '../shared/ui/Icon';
import PageHeader from '../shared/ui/PageHeader';
import s from './Stub.module.scss';

/** Телефон: разделы, которых нет в нижней панели. */
export default function MorePage() {
  const me = useMe();
  return (
    <>
      <PageHeader title="Ещё" />
      <Link to="/profile" className={s.Stub__row}>
        <Icon name="user" />
        <b>Профиль</b>
        {me.data?.login ? <small>{me.data.login}</small> : null}
      </Link>
      {[...NAV.filter((n) => !TABS.some((t) => t.to === n.to)), ...EXTRA_NAV].map((n) => (
        <Link key={n.to} to={n.to} className={s.Stub__row}>
          <Icon name={n.icon} />
          <b>{n.label}</b>
        </Link>
      ))}
    </>
  );
}
