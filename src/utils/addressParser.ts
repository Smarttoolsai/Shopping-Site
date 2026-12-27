import { BANGLADESH_DIVISIONS } from '../config/bangladeshLocations';

export interface ParsedBangladeshAddress {
  division: string;
  district: string;
  upazila: string;
  areaVillage: string;
  fullAddress: string;
  landmark: string;
}

export interface PlaceAddressComponentLike {
  longText?: string | null;
  shortText?: string | null;
  types?: string[];
}

const DIVISION_ALIASES: Record<string, string> = {
  dhaka: 'Dhaka',
  'ঢাকা': 'Dhaka',
  'dhaka division': 'Dhaka',
  chattogram: 'Chattogram',
  chittagong: 'Chattogram',
  'চট্টগ্রাম': 'Chattogram',
  'chattogram division': 'Chattogram',
  'chittagong division': 'Chattogram',
  rajshahi: 'Rajshahi',
  'রাজশাহী': 'Rajshahi',
  'rajshahi division': 'Rajshahi',
  khulna: 'Khulna',
  'খুলনা': 'Khulna',
  'khulna division': 'Khulna',
  sylhet: 'Sylhet',
  'সিলেট': 'Sylhet',
  'sylhet division': 'Sylhet',
  barishal: 'Barishal',
  barisal: 'Barishal',
  'বরিশাল': 'Barishal',
  'barishal division': 'Barishal',
  'barisal division': 'Barishal',
  rangpur: 'Rangpur',
  'রংপুর': 'Rangpur',
  'rangpur division': 'Rangpur',
  mymensingh: 'Mymensingh',
  'ময়মনসিংহ': 'Mymensingh',
  'mymensingh division': 'Mymensingh',
};

const DISTRICT_ALIASES: Record<string, string> = {
  dhaka: 'Dhaka',
  dacca: 'Dhaka',
  'ঢাকা': 'Dhaka',
  gazipur: 'Gazipur',
  'গাজীপুর': 'Gazipur',
  narayanganj: 'Narayanganj',
  'নারায়ণগঞ্জ': 'Narayanganj',
  tangail: 'Tangail',
  'টাঙ্গাইল': 'Tangail',
  chittagong: 'Chattogram',
  chattogram: 'Chattogram',
  'চট্টগ্রাম': 'Chattogram',
  comilla: 'Cumilla',
  cumilla: 'Cumilla',
  'কুমিল্লা': 'Cumilla',
  'coxs bazar': "Cox's Bazar",
  "cox's bazar": "Cox's Bazar",
  'কক্সবাজার': "Cox's Bazar",
  bogra: 'Bogura',
  bogura: 'Bogura',
  'বগুড়া': 'Bogura',
  jessore: 'Jashore',
  jashore: 'Jashore',
  'যশোর': 'Jashore',
  barisal: 'Barishal',
  barishal: 'Barishal',
  'বরিশাল': 'Barishal',
  jhalokathi: 'Jhalokati',
  jhalokati: 'Jhalokati',
  nawabganj: 'Chapainawabganj',
  chapainawabganj: 'Chapainawabganj',
  sylhet: 'Sylhet',
  'সিলেট': 'Sylhet',
  khulna: 'Khulna',
  'খুলনা': 'Khulna',
  rajshahi: 'Rajshahi',
  'রাজশাহী': 'Rajshahi',
  rangpur: 'Rangpur',
  'রংপুর': 'Rangpur',
  mymensingh: 'Mymensingh',
  'ময়মনসিংহ': 'Mymensingh',
};

function cleanToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\b(division|district|zila|zilla|sadar|city)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchDistrictAndDivision(raw: string): { division: string; district: string } | null {
  const lowered = raw.trim().toLowerCase();
  const cleaned = cleanToken(raw);
  const aliasTarget = DISTRICT_ALIASES[lowered] || DISTRICT_ALIASES[cleaned];

  for (const div of BANGLADESH_DIVISIONS) {
    for (const dist of div.districts) {
      const distLower = dist.toLowerCase();
      if (
        (aliasTarget && dist === aliasTarget) ||
        lowered === distLower ||
        cleaned === distLower ||
        lowered.includes(distLower)
      ) {
        return { division: div.name, district: dist };
      }
    }
  }
  return null;
}

function matchDivision(raw: string): string | null {
  const lowered = raw.trim().toLowerCase();
  const cleaned = cleanToken(raw);
  if (DIVISION_ALIASES[lowered]) return DIVISION_ALIASES[lowered];
  if (DIVISION_ALIASES[cleaned]) return DIVISION_ALIASES[cleaned];
  for (const div of BANGLADESH_DIVISIONS) {
    if (lowered.includes(div.name.toLowerCase())) return div.name;
  }
  return null;
}

function getByType(components: PlaceAddressComponentLike[], type: string): string {
  for (const comp of components) {
    if (Array.isArray(comp.types) && comp.types.includes(type)) {
      const text = (comp.longText || comp.shortText || '').trim();
      if (text) return text;
    }
  }
  return '';
}

function cleanAdminSuffix(raw: string): string {
  return raw.replace(/\s+(Division|District|Zila|Zilla)$/i, '').trim();
}

/**
 * Maps Google Places API (New) `addressComponents` + `formattedAddress`
 * onto BazarMart BD's Bangladesh checkout address fields without dropping
 * rural/street details.
 */
export function parseBangladeshPlaceAddress(params: {
  addressComponents?: PlaceAddressComponentLike[] | null;
  formattedAddress?: string | null;
  displayName?: string | null;
  fallbackDivision?: string;
  fallbackDistrict?: string;
}): ParsedBangladeshAddress {
  const components = Array.isArray(params.addressComponents) ? params.addressComponents : [];
  const formatted = (params.formattedAddress || '').trim();
  const displayName = (params.displayName || '').trim();

  const admin1 = getByType(components, 'administrative_area_level_1');
  const admin2 = getByType(components, 'administrative_area_level_2');
  const admin3 = getByType(components, 'administrative_area_level_3');
  const locality = getByType(components, 'locality');
  const subloc1 = getByType(components, 'sublocality_level_1');
  const subloc2 = getByType(components, 'sublocality_level_2');
  const subloc = getByType(components, 'sublocality');
  const neighborhood = getByType(components, 'neighborhood');
  const route = getByType(components, 'route');
  const streetNumber = getByType(components, 'street_number');
  const premise = getByType(components, 'premise');
  const poi = getByType(components, 'point_of_interest');

  let division = '';
  let district = '';

  const districtCandidates = [admin2, locality, admin3].filter(Boolean);
  for (const candidate of districtCandidates) {
    const matched = matchDistrictAndDivision(candidate);
    if (matched) {
      division = matched.division;
      district = matched.district;
      break;
    }
  }

  if (!division && admin1) {
    division = matchDivision(admin1) || '';
  }

  if (!district && formatted) {
    const parts = formatted.split(',').map((p) => p.trim());
    for (const part of parts) {
      const matched = matchDistrictAndDivision(part);
      if (matched) {
        division = division || matched.division;
        district = matched.district;
        break;
      }
    }
  }

  if (!division) {
    division = params.fallbackDivision || 'Dhaka';
  }
  if (!district) {
    const divObj = BANGLADESH_DIVISIONS.find((d) => d.name === division);
    if (params.fallbackDistrict && divObj?.districts.includes(params.fallbackDistrict)) {
      district = params.fallbackDistrict;
    } else {
      district = divObj?.districts[0] || 'Dhaka';
    }
  }

  // Upazila / Thana: prefer level_3, else sublocality_level_1, else locality if distinct from district
  const upazilaRaw =
    admin3 ||
    subloc1 ||
    subloc ||
    (locality && cleanAdminSuffix(locality).toLowerCase() !== district.toLowerCase()
      ? locality
      : '') ||
    cleanAdminSuffix(admin2);

  const upazila = cleanAdminSuffix(upazilaRaw).slice(0, 80);

  // Area / Village: neighborhood or sublocality_level_2
  const areaVillage = (subloc2 || neighborhood || (subloc1 && subloc1 !== upazila ? subloc1 : ''))
    .trim()
    .slice(0, 120);

  // Full street address: keep house/road/premise + clean formatted fallback
  const streetParts = [streetNumber, route, premise]
    .map((s) => s.trim())
    .filter(Boolean);

  let fullAddress = '';
  if (streetParts.length > 0 && formatted) {
    // Keep formatted address with trailing country stripped if concise, else combine street parts
    const withoutCountry = formatted.replace(/,?\s*Bangladesh\s*$/i, '').trim();
    fullAddress = withoutCountry || streetParts.join(', ');
  } else if (formatted) {
    fullAddress = formatted.replace(/,?\s*Bangladesh\s*$/i, '').trim();
  } else {
    fullAddress = [displayName, streetParts.join(' '), areaVillage, upazila, district]
      .filter(Boolean)
      .join(', ');
  }

  // If user selected a landmark / POI not already inside fullAddress, capture it
  let landmark = '';
  if (poi && !fullAddress.toLowerCase().includes(poi.toLowerCase())) {
    landmark = poi.slice(0, 120);
  } else if (
    displayName &&
    displayName.toLowerCase() !== district.toLowerCase() &&
    displayName.toLowerCase() !== upazila.toLowerCase() &&
    !fullAddress.toLowerCase().includes(displayName.toLowerCase())
  ) {
    landmark = displayName.slice(0, 120);
  }

  return {
    division,
    district,
    upazila,
    areaVillage,
    fullAddress: fullAddress.slice(0, 280),
    landmark,
  };
}
