import { isRouteErrorResponse, useRouteError } from 'react-router';
import Message from '../shared/ui/Message';

/** Ошибка внутри экрана: остальная CRM продолжает работать. */
export default function RouteErrorPage() {
  const err = useRouteError();
  const text = isRouteErrorResponse(err)
    ? `${err.status} ${err.statusText}`
    : err instanceof Error
      ? err.message
      : 'Неизвестная ошибка';
  return (
    <Message
      title="Экран сломался"
      action={{ label: 'Перезагрузить', onClick: () => location.reload() }}
    >
      {text}
    </Message>
  );
}
