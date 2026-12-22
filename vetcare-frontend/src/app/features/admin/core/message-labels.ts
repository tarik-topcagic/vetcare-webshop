type PluralForm = 'one' | 'few' | 'many';

function pluralForm(n: number): PluralForm {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

export function unreadCountLabel(n: number): string {
  switch (pluralForm(n)) {
    case 'one':
      return `${n} nepročitana poruka`;
    case 'few':
      return `${n} nepročitane poruke`;
    default:
      return `${n} nepročitanih poruka`;
  }
}

export function newMessagesText(n: number): string {
  if (n === 1) return 'Stigla je nova poruka preko kontakt forme.';
  switch (pluralForm(n)) {
    case 'one':
      return `Stigla je ${n} nova poruka preko kontakt forme.`;
    case 'few':
      return `Stigle su ${n} nove poruke preko kontakt forme.`;
    default:
      return `Stiglo je ${n} novih poruka preko kontakt forme.`;
  }
}

const MESSAGE_DATE_FORMAT = new Intl.DateTimeFormat('bs-BA', {
  timeZone: 'Europe/Sarajevo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatMessageDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = MESSAGE_DATE_FORMAT.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}.${get('month')}.${get('year')}. u ${get('hour')}:${get('minute')}`;
}
