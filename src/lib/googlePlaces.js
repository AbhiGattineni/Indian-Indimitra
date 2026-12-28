// Thin wrapper over Google Places API (New) — called directly from the browser
// via fetch (supports CORS for client-side use, with session tokens so
// keystrokes + Place Details are billed as one session).
// Needs VITE_GOOGLE_MAPS_API_KEY in .env (and in GitHub Actions secrets for CI).
const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

export const placesEnabled = Boolean(API_KEY);

if (!placesEnabled && typeof window !== 'undefined') {
  // eslint-disable-next-line no-console
  console.warn('Address autocomplete disabled: VITE_GOOGLE_MAPS_API_KEY is not set in .env.');
}

export function createPlacesSessionToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function extractGoogleError(errBody) {
  try {
    const parsed = JSON.parse(errBody);
    return parsed?.error?.message || '';
  } catch {
    return '';
  }
}

// Returns { suggestions: [{ placeId, text }], apiError: string | null }
export async function autocompleteAddress(input, countryCode, sessionToken) {
  if (!placesEnabled || !input?.trim()) return { suggestions: [], apiError: null };
  const region = typeof countryCode === 'string' && /^[A-Z]{2}$/.test(countryCode.trim().toUpperCase())
    ? countryCode.trim().toUpperCase()
    : '';
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': API_KEY },
      body: JSON.stringify({
        input: input.trim(),
        ...(region ? { includedRegionCodes: [region] } : {}),
        ...(sessionToken ? { sessionToken } : {}),
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      const detail = extractGoogleError(errBody);
      // eslint-disable-next-line no-console
      console.warn('Places autocomplete failed:', res.status, detail || errBody);
      let msg = detail
        ? `Google Places API (${res.status}): ${detail}`
        : `Google Places API error (${res.status}).`;
      if (res.status === 403 && !detail) {
        msg = `Google Maps API key rejected ${window.location.origin} (HTTP 403). Enable "Places API (New)" and allow ${window.location.origin}/* in Google Cloud Console API key restrictions.`;
      }
      return { suggestions: [], apiError: msg };
    }
    const data = await res.json();
    const suggestions = (data.suggestions || [])
      .map((s) => s.placePrediction)
      .filter(Boolean)
      .map((p) => ({ placeId: p.placeId, text: p.text?.text || '' }));
    return { suggestions, apiError: null };
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('Places autocomplete request errored:', e);
    return { suggestions: [], apiError: 'Network error contacting Google Places API.' };
  }
}

function componentByType(components, type) {
  return components.find((c) => c.types?.includes(type));
}

// Maps Google's address components onto this app's address shape
// ({ line, city, state, pincode, countryCode, formattedAddress }).
function parseAddressComponents(components, formattedAddress = '') {
  const streetNumber = componentByType(components, 'street_number')?.longText || '';
  const route = componentByType(components, 'route')?.longText || '';
  const premise = componentByType(components, 'premise')?.longText || '';
  const sublocality = componentByType(components, 'sublocality_level_1')?.longText
    || componentByType(components, 'sublocality')?.longText
    || componentByType(components, 'neighborhood')?.longText || '';
  const locality = componentByType(components, 'locality')?.longText
    || componentByType(components, 'postal_town')?.longText
    || componentByType(components, 'administrative_area_level_2')?.longText || '';
  const stateShort = componentByType(components, 'administrative_area_level_1')?.shortText || '';
  const pincode = componentByType(components, 'postal_code')?.longText || '';
  const countryCode = componentByType(components, 'country')?.shortText || '';

  let line = [streetNumber, route].filter(Boolean).join(' ');
  if (!line) {
    line = [premise, sublocality].filter(Boolean).join(', ')
      || (formattedAddress ? formattedAddress.split(',')[0].trim() : '');
  }

  // For US addresses, include state abbreviation (e.g. "Sunnyvale, CA").
  const city = countryCode === 'US' && locality && stateShort
    ? `${locality}, ${stateShort}`
    : locality || stateShort;

  return {
    line,
    city,
    state: stateShort,
    pincode,
    countryCode,
    formattedAddress: formattedAddress || [line, city, pincode].filter(Boolean).join(', '),
  };
}

export async function getPlaceAddress(placeId, sessionToken) {
  if (!placesEnabled || !placeId) return null;
  try {
    const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
    if (sessionToken) url.searchParams.set('sessionToken', sessionToken);
    const res = await fetch(url.toString(), {
      headers: {
        'X-Goog-Api-Key': API_KEY,
        'X-Goog-FieldMask': 'addressComponents,formattedAddress',
      },
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      const detail = extractGoogleError(errBody);
      // eslint-disable-next-line no-console
      console.warn('Place details lookup failed:', res.status, detail || errBody);
      return { _apiError: detail ? `Google Places Details (${res.status}): ${detail}` : `Google Places Details error (${res.status}).` };
    }
    const place = await res.json();
    return parseAddressComponents(place.addressComponents || [], place.formattedAddress || '');
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('Place details lookup errored:', e);
    return { _apiError: 'Network error fetching address details from Google Places.' };
  }
}
