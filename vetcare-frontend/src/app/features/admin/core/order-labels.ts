export type OrderStatus = 'Nova' | 'Potvrđena' | 'Realizovana' | 'Otkazana';

export const ORDER_STATUSES: readonly OrderStatus[] = ['Nova', 'Potvrđena', 'Realizovana', 'Otkazana'];

export type OrderEmailState = 'sent' | 'failed' | 'none' | 'sending';

export const EMAIL_SENDING_TEXT = 'Slanje u toku…';

const STATUS_CLASS: Record<OrderStatus, string> = {
  Nova: 'status-new',
  Potvrđena: 'status-confirmed',
  Realizovana: 'status-done',
  Otkazana: 'status-cancelled',
};

export function orderStatusClass(status: string): string {
  return STATUS_CLASS[status as OrderStatus] ?? 'status-cancelled';
}

export function isOrderStatus(value: string | null | undefined): value is OrderStatus {
  return ORDER_STATUSES.includes(value as OrderStatus);
}

function isFew(n: number): boolean {
  const mod10 = n % 10;
  const mod100 = n % 100;
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14);
}

function isOne(n: number): boolean {
  return n % 10 === 1 && n % 100 !== 11;
}

export function newOrdersCountLabel(n: number): string {
  if (isOne(n)) return `${n} nova narudžba`;
  if (isFew(n)) return `${n} nove narudžbe`;
  return `${n} novih narudžbi`;
}

export function newOrdersArrivedText(n: number): string {
  if (n === 1) return 'Stigla je nova narudžba.';
  if (isOne(n)) return `Stigla je ${n} nova narudžba.`;
  if (isFew(n)) return `Stigle su ${n} nove narudžbe.`;
  return `Stiglo je ${n} novih narudžbi.`;
}

export function piecesLabel(n: number): string {
  return isOne(n) ? `${n} komad` : `${n} komada`;
}

export function linesLabel(n: number): string {
  if (isOne(n)) return `${n} stavka`;
  if (isFew(n)) return `${n} stavke`;
  return `${n} stavki`;
}

export interface OrderEmailSummary {
  text: string;
  detail: string;
  tone: 'ok' | 'warn' | 'none';
}

export function orderEmailSummary(owner: OrderEmailState, customer: OrderEmailState): OrderEmailSummary {
  if (owner === 'sent' && customer === 'sent') {
    return { text: 'Poslano', detail: 'Oba e-maila su poslana.', tone: 'ok' };
  }
  if (owner === 'sending' || customer === 'sending') {
    return { text: EMAIL_SENDING_TEXT, detail: 'E-mailovi za ovu narudžbu se još šalju.', tone: 'none' };
  }
  const failed = owner === 'failed' || customer === 'failed';
  const tone = failed ? 'warn' : 'none';
  if (owner !== 'sent' && customer !== 'sent') {
    return { text: 'Nije poslano', detail: 'Nijedan e-mail nije poslan.', tone };
  }
  if (customer !== 'sent') {
    return { text: 'Kupcu nije poslano', detail: 'Potvrda kupcu nije poslana. Kontaktirajte kupca telefonom.', tone };
  }
  return { text: 'Obavijest nije poslana', detail: 'Obavijest o narudžbi na e-mail apoteke nije poslana.', tone };
}
