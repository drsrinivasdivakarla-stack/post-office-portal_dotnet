import { HttpError } from './errors.js';

export interface AddressLookup {
  zipCode: string;
  street: string;
  city: string;
  municipality: string;
  province: string;
  country: string;
  lat?: number;
  lon?: number;
  displayName: string;
}

/**
 * One entry per supported country. To add a country, add an entry here:
 * its postal code format and (optionally) an address lookup function.
 * Nothing else in the backend or frontend needs to change.
 */
export interface CountryConfig {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  postalLabel: string; // what the country calls it: "Postcode", "PIN code", ...
  example: string;
  pattern: RegExp;
  normalize(zip: string): string;
  lookup?(zip: string): Promise<AddressLookup>; // omit => user types the address
  provider?: string; // name of the address service, if any
  builtin?: boolean; // built-in countries cannot be removed
}

export const DEFAULT_COUNTRY = 'NL';

async function getJson(url: string, service: string): Promise<any> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    throw new HttpError(502, `${service} is not reachable right now`);
  }
}

const netherlands: CountryConfig = {
  code: 'NL',
  builtin: true,
  provider: 'PDOK',
  name: 'Netherlands',
  postalLabel: 'Postcode',
  example: '1011AB',
  pattern: /^[1-9]\d{3}\s?[A-Za-z]{2}$/,
  normalize: (z) => z.replace(/\s/g, '').toUpperCase(),
  // Free PDOK Locatieserver, no API key
  async lookup(zip) {
    const url = `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${zip}&fq=type:postcode&rows=1&fl=weergavenaam,straatnaam,woonplaatsnaam,gemeentenaam,provincienaam,postcode,centroide_ll`;
    const doc = (await getJson(url, 'Postcode service (PDOK)')).response
      ?.docs?.[0];
    if (!doc || doc.postcode !== zip)
      throw new HttpError(404, `Postcode ${zip} not found`);
    const m = /POINT\(([-\d.]+) ([-\d.]+)\)/.exec(doc.centroide_ll ?? '');
    return {
      zipCode: zip,
      street: doc.straatnaam ?? '',
      city: doc.woonplaatsnaam ?? '',
      municipality: doc.gemeentenaam ?? '',
      province: doc.provincienaam ?? '',
      country: 'NL',
      lat: m ? Number(m[2]) : undefined,
      lon: m ? Number(m[1]) : undefined,
      displayName: doc.weergavenaam ?? '',
    };
  },
};

const india: CountryConfig = {
  code: 'IN',
  builtin: true,
  provider: 'postalpincode.in',
  name: 'India',
  postalLabel: 'PIN code',
  example: '110001',
  pattern: /^[1-9]\d{5}$/,
  normalize: (z) => z.replace(/\s/g, ''),
  // Free api.postalpincode.in, no API key
  async lookup(zip) {
    const data = await getJson(
      `https://api.postalpincode.in/pincode/${zip}`,
      'PIN code service',
    );
    const po = data?.[0]?.PostOffice?.[0];
    if (!po) throw new HttpError(404, `PIN code ${zip} not found`);
    return {
      zipCode: zip,
      street: po.Name ?? '',
      city: po.District ?? '',
      municipality: po.Block ?? '',
      province: po.State ?? '',
      country: 'IN',
      displayName: `${po.Name}, ${po.District}, ${po.State} ${zip}`,
    };
  },
};

export const COUNTRIES: Record<string, CountryConfig> = {
  NL: netherlands,
  IN: india,
};

// ---- Countries added by an admin at runtime ----

/** Countries covered by the free Zippopotam.us service (no API key). */
const ZIPPOPOTAM = new Set(
  'AD AR AS AT AU BD BE BG BR CA CH CZ DE DK DO ES FI FO FR GB GF GG GL GP GT GU HR HU IE IM IS IT JE JP LI LK LT LU LV MC MD MH MK MP MQ MT MX MY NC NO NZ PH PK PL PM PR PT PW RE RO RU SE SG SI SJ SK SM TH TR US VA VI WF YT ZA'.split(
    ' ',
  ),
);

/** Known postal code formats: [label, example, regex]. Others get a permissive default the admin can edit. */
const FORMATS: Record<string, [string, string, string]> = {
  GB: [
    'Postcode',
    'SW1A 1AA',
    '^[A-Za-z]{1,2}\\d[A-Za-z\\d]?\\s?\\d[A-Za-z]{2}$',
  ],
  US: ['ZIP code', '90210', '^\\d{5}(-\\d{4})?$'],
  CA: ['Postal code', 'M5S 1A1', '^[A-Za-z]\\d[A-Za-z]\\s?\\d[A-Za-z]\\d$'],
  DE: ['Postleitzahl', '10115', '^\\d{5}$'],
  FR: ['Code postal', '75001', '^\\d{5}$'],
  BE: ['Postal code', '1000', '^[1-9]\\d{3}$'],
  AT: ['Postal code', '1010', '^\\d{4}$'],
  CH: ['Postal code', '8001', '^[1-9]\\d{3}$'],
  ES: ['Postal code', '28001', '^\\d{5}$'],
  IT: ['CAP', '00100', '^\\d{5}$'],
  PT: ['Postal code', '1000-001', '^\\d{4}-\\d{3}$'],
  SE: ['Postal code', '111 22', '^\\d{3}\\s?\\d{2}$'],
  NO: ['Postal code', '0150', '^\\d{4}$'],
  DK: ['Postal code', '1050', '^\\d{4}$'],
  FI: ['Postal code', '00100', '^\\d{5}$'],
  IE: ['Eircode', 'D02 X285', '^[A-Za-z]\\d{2}\\s?[A-Za-z\\d]{4}$'],
  PL: ['Postal code', '00-001', '^\\d{2}-\\d{3}$'],
  CZ: ['Postal code', '110 00', '^\\d{3}\\s?\\d{2}$'],
  JP: ['Postal code', '100-0001', '^\\d{3}-?\\d{4}$'],
  BR: ['CEP', '01001-000', '^\\d{5}-?\\d{3}$'],
  MX: ['Postal code', '06000', '^\\d{5}$'],
  AU: ['Postcode', '2000', '^\\d{4}$'],
  NZ: ['Postcode', '6011', '^\\d{4}$'],
  SG: ['Postal code', '018956', '^\\d{6}$'],
  ZA: ['Postal code', '0001', '^\\d{4}$'],
  LU: ['Postal code', '1009', '^\\d{4}$'],
};

const generalPattern = '^[A-Za-z0-9][A-Za-z0-9 \\-]{2,9}$';

const tidy = (z: string) => z.trim().toUpperCase().replace(/\s+/g, ' ');

/** Zippopotam only knows the outward part for UK and Canadian codes. */
function zippoKey(code: string, zip: string): string {
  if (code === 'GB') return zip.replace(/\s/g, '').slice(0, -3);
  if (code === 'CA') return zip.replace(/\s/g, '').slice(0, 3);
  return zip;
}

function zippopotamLookup(code: string): CountryConfig['lookup'] {
  return async (zip) => {
    const key = zippoKey(code, zip);
    let res: Response;
    try {
      res = await fetch(
        `https://api.zippopotam.us/${code.toLowerCase()}/${encodeURIComponent(key)}`,
        { signal: AbortSignal.timeout(8000) },
      );
    } catch {
      throw new HttpError(
        502,
        'Postal code service (Zippopotam) is not reachable right now',
      );
    }
    if (res.status === 404)
      throw new HttpError(404, `Postal code ${zip} not found`);
    if (!res.ok)
      throw new HttpError(
        502,
        'Postal code service (Zippopotam) returned an error',
      );
    const place = ((await res.json()) as any).places?.[0];
    if (!place) throw new HttpError(404, `Postal code ${zip} not found`);
    return {
      zipCode: zip,
      street: place['place name'] ?? '',
      city: place['place name'] ?? '',
      municipality: '',
      province: place.state ?? '',
      country: code,
      lat: Number(place.latitude) || undefined,
      lon: Number(place.longitude) || undefined,
      displayName: `${place['place name']}, ${place.state ?? ''} ${zip}`.trim(),
    };
  };
}

export interface CountryDraft {
  code: string;
  name: string;
  postalLabel: string;
  example: string;
  pattern: string;
  hasLookup: boolean;
  provider?: string;
}

/** Works out sensible settings for a country from its ISO code only. The admin can override them. */
export function suggestCountry(rawCode: string): CountryDraft {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code))
    throw new HttpError(400, 'Country code must be 2 letters (ISO), e.g. DE');
  let name = code;
  try {
    name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    /* unknown code */
  }
  if (name === code || name === 'Unknown Region')
    throw new HttpError(400, `"${code}" is not a known country code`);
  const [postalLabel, example, pattern] = FORMATS[code] ?? [
    'Postal code',
    '',
    generalPattern,
  ];
  const hasLookup = ZIPPOPOTAM.has(code);
  return {
    code,
    name,
    postalLabel,
    example,
    pattern,
    hasLookup,
    provider: hasLookup ? 'Zippopotam.us' : undefined,
  };
}

export function addCountry(
  input: Partial<CountryDraft> & { code?: string },
): CountryConfig {
  const s = suggestCountry(input.code ?? '');
  if (COUNTRIES[s.code])
    throw new HttpError(409, `${COUNTRIES[s.code].name} is already added`);
  const pattern = (input.pattern ?? s.pattern).trim() || s.pattern;
  try {
    new RegExp(pattern);
  } catch {
    throw new HttpError(
      400,
      'Postal code pattern is not a valid regular expression',
    );
  }
  const c: CountryConfig = {
    code: s.code,
    name: input.name?.trim() || s.name,
    postalLabel: input.postalLabel?.trim() || s.postalLabel,
    example: input.example?.trim() ?? s.example,
    pattern: new RegExp(pattern),
    normalize: tidy,
    lookup: s.hasLookup ? zippopotamLookup(s.code) : undefined,
    provider: s.provider,
  };
  COUNTRIES[c.code] = c;
  return c;
}

/** Re-creates a country saved in the database (used at start-up). */
export function registerStoredCountry(r: {
  code: string;
  name: string;
  postalLabel: string;
  example: string;
  pattern: string;
  provider: string | null;
}) {
  const code = r.code.trim().toUpperCase();
  if (COUNTRIES[code]) return;
  COUNTRIES[code] = {
    code,
    name: r.name,
    postalLabel: r.postalLabel,
    example: r.example,
    pattern: new RegExp(r.pattern),
    normalize: tidy,
    lookup: r.provider === 'Zippopotam.us' ? zippopotamLookup(code) : undefined,
    provider: r.provider ?? undefined,
  };
}

export function removeCountry(code: string) {
  const c = getCountry(code);
  if (c.builtin)
    throw new HttpError(400, `${c.name} is built in and cannot be removed`);
  delete COUNTRIES[c.code];
}

export function getCountry(code: string | undefined): CountryConfig {
  const c = COUNTRIES[(code ?? DEFAULT_COUNTRY).toUpperCase()];
  if (!c) throw new HttpError(400, `Country ${code} is not supported`);
  return c;
}

export function normalizePostal(
  country: string | undefined,
  zip: string,
): string {
  const c = getCountry(country);
  if (!c.pattern.test(zip.trim()))
    throw new HttpError(400, `${c.postalLabel} must look like ${c.example}`);
  return c.normalize(zip.trim());
}

export async function lookupPostal(
  country: string | undefined,
  zip: string,
): Promise<AddressLookup> {
  const c = getCountry(country);
  if (!c.lookup)
    throw new HttpError(400, `Address lookup is not available for ${c.name}`);
  return c.lookup(normalizePostal(country, zip));
}
