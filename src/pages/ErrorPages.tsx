import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Message } from '../shared/ui/State';

export function NotFoundPage() {
  return (
    <Message title="Такой страницы нет">
      <Link to="/">Вернуться на «Сегодня»</Link>
    </Message>
  );
}

/** Ошибка внутри экрана: остальная CRM продолжает работать. */
export function RouteErrorPage() {
  const err = useRouteError();
  const text = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : err instanceof Error ? err.message : 'Неизвестная ошибка';
  return <Message title="Экран сломался" action={{ label: 'Перезагрузить', onClick: () => location.reload() }}>{text}</Message>;
}
