import { Link } from 'react-router';
import Message from '../shared/ui/Message';

export default function NotFoundPage() {
  return (
    <Message title="Такой страницы нет">
      <Link to="/">Вернуться на «Сегодня»</Link>
    </Message>
  );
}
