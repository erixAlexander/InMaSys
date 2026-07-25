/**
 * Monedas, zonas horarias y formatos regionales.
 *
 * En un solo sitio a proposito: estas listas se usan en el alta de clientes y
 * en los ajustes de cada cuenta. Estaban duplicadas y anadir una moneda
 * significaba acordarse de tocar dos archivos. Ahora es una linea aqui.
 */

export interface CurrencyOption {
  code: string;
  label: string;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: 'MXN', label: 'Peso mexicano' },
  { code: 'USD', label: 'Dólar estadounidense' },
  { code: 'VES', label: 'Bolívar venezolano' },
  { code: 'COP', label: 'Peso colombiano' },
  { code: 'ARS', label: 'Peso argentino' },
  { code: 'CLP', label: 'Peso chileno' },
  { code: 'PEN', label: 'Sol peruano' },
  { code: 'BOB', label: 'Boliviano' },
  { code: 'UYU', label: 'Peso uruguayo' },
  { code: 'PYG', label: 'Guaraní paraguayo' },
  { code: 'BRL', label: 'Real brasileño' },
  { code: 'CRC', label: 'Colón costarricense' },
  { code: 'GTQ', label: 'Quetzal guatemalteco' },
  { code: 'DOP', label: 'Peso dominicano' },
  { code: 'HNL', label: 'Lempira hondureño' },
  { code: 'NIO', label: 'Córdoba nicaragüense' },
  { code: 'PAB', label: 'Balboa panameño' },
  { code: 'EUR', label: 'Euro' },
];

export const TIMEZONES: string[] = [
  'America/Mexico_City',
  'America/Tijuana',
  'America/Monterrey',
  'America/Caracas',
  'America/Bogota',
  'America/Lima',
  'America/Guayaquil',
  'America/La_Paz',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Montevideo',
  'America/Asuncion',
  'America/Sao_Paulo',
  'America/Guatemala',
  'America/Tegucigalpa',
  'America/Managua',
  'America/Costa_Rica',
  'America/Panama',
  'America/Santo_Domingo',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/Madrid',
];

export interface LocaleOption {
  code: string;
  label: string;
}

export const LOCALES: LocaleOption[] = [
  { code: 'es-MX', label: 'Español (México)' },
  { code: 'es-VE', label: 'Español (Venezuela)' },
  { code: 'es-CO', label: 'Español (Colombia)' },
  { code: 'es-AR', label: 'Español (Argentina)' },
  { code: 'es-CL', label: 'Español (Chile)' },
  { code: 'es-PE', label: 'Español (Perú)' },
  { code: 'es-EC', label: 'Español (Ecuador)' },
  { code: 'es-BO', label: 'Español (Bolivia)' },
  { code: 'es-UY', label: 'Español (Uruguay)' },
  { code: 'es-PY', label: 'Español (Paraguay)' },
  { code: 'es-GT', label: 'Español (Guatemala)' },
  { code: 'es-HN', label: 'Español (Honduras)' },
  { code: 'es-NI', label: 'Español (Nicaragua)' },
  { code: 'es-CR', label: 'Español (Costa Rica)' },
  { code: 'es-PA', label: 'Español (Panamá)' },
  { code: 'es-DO', label: 'Español (Rep. Dominicana)' },
  { code: 'es-ES', label: 'Español (España)' },
  { code: 'pt-BR', label: 'Portugués (Brasil)' },
  { code: 'en-US', label: 'Inglés (EE. UU.)' },
];

/** Etiqueta legible de una zona horaria: "America/Mexico City". */
export function timezoneLabel(timezone: string): string {
  return timezone.replace(/_/g, ' ');
}
