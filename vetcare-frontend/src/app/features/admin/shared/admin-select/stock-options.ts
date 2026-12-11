import { AdminSelectOption } from './admin-select';

export const STOCK_OPTIONS: AdminSelectOption[] = [
  { value: 'Dostupno', label: 'Dostupno', dotClass: 'dot-ok' },
  { value: 'Ograničene zalihe', label: 'Ograničene zalihe', dotClass: 'dot-warn' },
  { value: 'Nedostupno', label: 'Nedostupno', dotClass: 'dot-bad' },
];
