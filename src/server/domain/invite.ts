/** Ссылка-приглашение и человек в списке владельца: общие типы сервера и интерфейса. */
export interface IInvite {
  id: string;
  code: string;
  note: string;
  maxUses: number;
  used: number;
  expires: number;
  disabled: boolean;
  created: number;
}

export interface IPerson {
  id: string;
  login: string;
  name: string;
  email: string;
  telegram: string;
  instagram: string;
  whatsapp: string;
  created: number;
  disabled: boolean;
  /** Подпись ссылки, по которой человек пришёл. Пусто, если его создали вручную. */
  invite: string;
  byInvite: boolean;
}
