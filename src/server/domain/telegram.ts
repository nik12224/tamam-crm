/** Подключение Telegram в «Настройках»: общий тип сервера и интерфейса. */
export interface ITelegramState {
  /** Ключ бота на сервере есть. */
  ready: boolean;
  link: { name: string; username: string; created: number } | null;
}
