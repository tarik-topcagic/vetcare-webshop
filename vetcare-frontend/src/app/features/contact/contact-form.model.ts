export const CONTACT_TOPICS: readonly string[] = [
  'Pitanje o proizvodu',
  'Narudžba i dostava',
  'Saradnja',
  'Ostalo',
];

export const NAME_MAX = 100;
export const EMAIL_MAX = 200;
export const PHONE_MAX = 25;
export const MESSAGE_MAX = 2000;
const NAME_MIN = 2;
const PHONE_MIN = 6;
const MESSAGE_MIN = 10;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/;
const PHONE_PATTERN = /^[0-9 +\-()/]+$/;

export type ContactField = 'name' | 'email' | 'phone' | 'topic' | 'message';
export type ContactErrors = Partial<Record<ContactField, string>>;

export const PHONE_ALLOWED = /[0-9 +\-()/]/;

export function filterPhone(value: string): string {
  let result = '';
  for (const raw of value) {
    const code = raw.charCodeAt(0);
    const ch = code >= 0xff08 && code <= 0xff19 ? String.fromCharCode(code - 0xfee0) : raw;
    if (PHONE_ALLOWED.test(ch)) result += ch;
  }
  return result;
}

export interface ContactValues {
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
}

export interface ContactRequest extends ContactValues {
  website: string;
  elapsedMs: number;
}

export function singleLine(value: string): string {
  return value.replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim();
}

export function multiLine(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '')
    .trim();
}

export function normalizeContact(values: ContactValues): ContactValues {
  return {
    name: singleLine(values.name),
    email: singleLine(values.email),
    phone: singleLine(values.phone),
    topic: singleLine(values.topic),
    message: multiLine(values.message),
  };
}

export function validateContact(raw: ContactValues): ContactErrors {
  const v = normalizeContact(raw);
  const errors: ContactErrors = {};

  if (!v.name) {
    errors.name = 'Unesite ime i prezime.';
  } else if (v.name.length < NAME_MIN) {
    errors.name = `Ime i prezime mora imati najmanje ${NAME_MIN} znaka.`;
  } else if (v.name.length > NAME_MAX) {
    errors.name = `Ime i prezime može imati najviše ${NAME_MAX} znakova.`;
  }

  if (!v.email) {
    errors.email = 'Unesite email adresu.';
  } else if (v.email.length > EMAIL_MAX) {
    errors.email = `Email adresa može imati najviše ${EMAIL_MAX} znakova.`;
  } else if (!EMAIL_PATTERN.test(v.email)) {
    errors.email = 'Unesite ispravnu email adresu (npr. ime@primjer.ba).';
  }

  const digits = v.phone.replace(/\D/g, '').length;
  if (!v.phone) {
    errors.phone = 'Unesite broj telefona.';
  } else if (!PHONE_PATTERN.test(v.phone)) {
    errors.phone = 'Broj telefona može sadržavati samo cifre, razmake i znakove + - ( ) /.';
  } else if (v.phone.length < PHONE_MIN || v.phone.length > PHONE_MAX || digits < PHONE_MIN) {
    errors.phone = `Broj telefona mora imati od ${PHONE_MIN} do ${PHONE_MAX} znakova i najmanje ${PHONE_MIN} cifara.`;
  }

  if (!CONTACT_TOPICS.includes(v.topic)) {
    errors.topic = 'Odaberite temu.';
  }

  if (!v.message) {
    errors.message = 'Unesite poruku.';
  } else if (v.message.length < MESSAGE_MIN) {
    errors.message = `Poruka mora imati najmanje ${MESSAGE_MIN} znakova.`;
  } else if (v.message.length > MESSAGE_MAX) {
    errors.message = `Poruka može imati najviše ${MESSAGE_MAX} znakova.`;
  }

  return errors;
}
