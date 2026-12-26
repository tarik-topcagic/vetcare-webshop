import { EMAIL_MAX, NAME_MAX, PHONE_MAX, multiLine, singleLine, validateContact } from '../contact/contact-form.model';

export const ADDRESS_MAX = 200;
export const CITY_MAX = 100;
export const NOTE_MAX = 1000;
const ADDRESS_MIN = 3;
const CITY_MIN = 2;

export const CHECKOUT_LIMITS = {
  name: NAME_MAX,
  phone: PHONE_MAX,
  email: EMAIL_MAX,
  address: ADDRESS_MAX,
  city: CITY_MAX,
  note: NOTE_MAX,
} as const;

export type CheckoutField = 'name' | 'phone' | 'email' | 'address' | 'city' | 'note';
export type CheckoutErrors = Partial<Record<CheckoutField, string>>;

export const CHECKOUT_FIELD_ORDER: readonly CheckoutField[] = ['name', 'phone', 'email', 'address', 'city', 'note'];

export interface CheckoutValues {
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  note: string;
}

export const EMPTY_CHECKOUT: CheckoutValues = { name: '', phone: '', email: '', address: '', city: '', note: '' };

export interface OrderRequest extends CheckoutValues {
  website: string;
  elapsedMs: number;
  items: { productId: number; quantity: number }[];
}

export interface OrderLine {
  productId: number;
  name: string;
  packageSize: string | null;
  unitPrice: number;
  isSalePrice: boolean;
  quantity: number;
  lineTotal: number;
}

export interface OrderCreated {
  orderNumber: string;
  total: number;
  items: OrderLine[];
  confirmationSent: boolean;
}

export function normalizeCheckout(values: CheckoutValues): CheckoutValues {
  return {
    name: singleLine(values.name),
    phone: singleLine(values.phone),
    email: singleLine(values.email),
    address: singleLine(values.address),
    city: singleLine(values.city),
    note: multiLine(values.note),
  };
}

export function validateCheckout(raw: CheckoutValues): CheckoutErrors {
  const v = normalizeCheckout(raw);
  const contact = validateContact({ name: v.name, email: v.email, phone: v.phone, topic: '', message: '' });
  const errors: CheckoutErrors = {};
  if (contact.name) errors.name = contact.name;
  if (contact.phone) errors.phone = contact.phone;
  if (contact.email) errors.email = contact.email;

  if (!v.address) {
    errors.address = 'Unesite adresu.';
  } else if (v.address.length < ADDRESS_MIN) {
    errors.address = `Adresa mora imati najmanje ${ADDRESS_MIN} znaka.`;
  } else if (v.address.length > ADDRESS_MAX) {
    errors.address = `Adresa može imati najviše ${ADDRESS_MAX} znakova.`;
  }

  if (!v.city) {
    errors.city = 'Unesite grad.';
  } else if (v.city.length < CITY_MIN) {
    errors.city = `Naziv grada mora imati najmanje ${CITY_MIN} znaka.`;
  } else if (v.city.length > CITY_MAX) {
    errors.city = `Naziv grada može imati najviše ${CITY_MAX} znakova.`;
  }

  if (v.note.length > NOTE_MAX) {
    errors.note = `Napomena može imati najviše ${NOTE_MAX} znakova.`;
  }

  return errors;
}
