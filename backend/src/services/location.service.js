const DEHRADUN_VIEWBOX = '77.75,30.52,78.40,30.05';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const GEOCODE_TIMEOUT_MS = 3500;
const CACHE_TTL_MS = 10 * 60 * 1000;

const searchCache = new Map();

const DEHRADUN_PLACES = [
  { name: 'Clock Tower (Ghanta Ghar)', subtitle: 'Rajpur Road, Central Dehradun', lat: 30.3244, lng: 78.0418 },
  { name: 'Dehradun Railway Station', subtitle: 'Prince Chowk / Gandhi Road, Dehradun', lat: 30.3137, lng: 78.0335 },
  { name: 'ISBT Dehradun', subtitle: 'Haridwar Bypass Road, Majra, Dehradun', lat: 30.2882, lng: 78.0074 },
  { name: 'ISBT Flyover (Majra)', subtitle: 'Shimla Bypass Junction, Dehradun', lat: 30.2901, lng: 77.9976 },
  { name: 'Clement Town', subtitle: 'Post Office / Bell Road, Dehradun', lat: 30.2613, lng: 78.0120 },
  { name: 'Subhash Nagar', subtitle: 'Delhi-Dehradun Expressway, Dehradun', lat: 30.2781, lng: 77.9901 },
  { name: 'Turner Road, Clement Town', subtitle: 'Near GEHU Back Gate, Dehradun', lat: 30.2665, lng: 78.0055 },
  { name: 'Graphic Era Hill University (GEHU)', subtitle: 'Bell Road, Clement Town, Dehradun', lat: 30.2704, lng: 77.9944 },
  { name: 'Graphic Era Deemed University (GEU)', subtitle: 'Bell Road, Clement Town, Dehradun', lat: 30.2686, lng: 77.9958 },
  { name: 'Prem Nagar Market', subtitle: 'Chakrata Road (NH-7), Dehradun', lat: 30.3342, lng: 77.9620 },
  { name: 'Nanda Ki Chowki', subtitle: 'Prem Nagar, Chakrata Road, Dehradun', lat: 30.3395, lng: 77.9538 },
  { name: 'Sudhowala Chowk', subtitle: 'Chakrata Road, Dehradun', lat: 30.3446, lng: 77.9345 },
  { name: 'Selaqui Industrial Area', subtitle: 'Chakrata Road, Dehradun', lat: 30.3578, lng: 77.8565 },
  { name: 'Ballupur Chowk', subtitle: 'GMS Road & Chakrata Road Junction, Dehradun', lat: 30.3333, lng: 78.0107 },
  { name: 'Balliwala Chowk', subtitle: 'GMS Road, Dehradun', lat: 30.3248, lng: 78.0094 },
  { name: 'Kamla Palace / GMS Road', subtitle: 'General Mahadev Singh Road, Dehradun', lat: 30.3108, lng: 78.0056 },
  { name: 'Vasant Vihar', subtitle: 'Chakrata Road / Panditwari, Dehradun', lat: 30.3238, lng: 77.9970 },
  { name: 'Panditwari', subtitle: 'Chakrata Road, Dehradun', lat: 30.3312, lng: 77.9830 },
  { name: 'Indira Nagar', subtitle: 'Vasant Vihar, Dehradun', lat: 30.3195, lng: 78.0018 },
  { name: 'Patel Nagar', subtitle: 'Saharanpur Road, Dehradun', lat: 30.3075, lng: 78.0195 },
  { name: 'Saharanpur Chowk', subtitle: 'Arhat Bazar, Dehradun', lat: 30.3175, lng: 78.0290 },
  { name: 'Niranjanpur Sabzi Mandi', subtitle: 'Saharanpur Road, Dehradun', lat: 30.2995, lng: 78.0145 },
  { name: 'Majra Chowk', subtitle: 'Saharanpur Road / Shimla Bypass, Dehradun', lat: 30.2932, lng: 77.9985 },
  { name: 'Shimla Bypass Chowk', subtitle: 'Majra / Sewla Kalan, Dehradun', lat: 30.2958, lng: 77.9890 },
  { name: 'Mohabbewala', subtitle: 'Delhi-Dehradun Highway, Dehradun', lat: 30.2642, lng: 77.9735 },
  { name: 'Kargi Chowk', subtitle: 'Haridwar Bypass Road, Dehradun', lat: 30.2896, lng: 78.0258 },
  { name: 'Rispana Pul', subtitle: 'Haridwar Road / Haridwar Bypass, Dehradun', lat: 30.2921, lng: 78.0531 },
  { name: 'Jogiwala Chowk', subtitle: 'Haridwar Road, Dehradun', lat: 30.2894, lng: 78.0672 },
  { name: 'Mothrowala', subtitle: 'Banjarawala / Kargi Corridor, Dehradun', lat: 30.2688, lng: 78.0332 },
  { name: 'Banjarawala', subtitle: 'Kargi Road, Dehradun', lat: 30.2785, lng: 78.0265 },
  { name: 'Race Course', subtitle: 'Bannu School / Haridwar Road, Dehradun', lat: 30.3088, lng: 78.0445 },
  { name: 'Dharampur', subtitle: 'Haridwar Road, Dehradun', lat: 30.3055, lng: 78.0495 },
  { name: 'Dalanwala', subtitle: 'EC Road / Curzon Road, Dehradun', lat: 30.3186, lng: 78.0558 },
  { name: 'Survey Chowk', subtitle: 'EC Road / Rajpur Road, Dehradun', lat: 30.3245, lng: 78.0522 },
  { name: 'Parade Ground', subtitle: 'Lansdowne Chowk, Central Dehradun', lat: 30.3228, lng: 78.0458 },
  { name: 'Paltan Bazaar', subtitle: 'Clock Tower South, Dehradun', lat: 30.3198, lng: 78.0392 },
  { name: 'Astley Hall', subtitle: 'Rajpur Road, Dehradun', lat: 30.3278, lng: 78.0448 },
  { name: 'Dilaram Chowk', subtitle: 'Rajpur Road / Cantt Road, Dehradun', lat: 30.3372, lng: 78.0565 },
  { name: 'Hathibarkala', subtitle: 'New Cantt Road / Survey of India, Dehradun', lat: 30.3408, lng: 78.0502 },
  { name: 'Jakhan', subtitle: 'Rajpur Road, Dehradun', lat: 30.3702, lng: 78.0772 },
  { name: 'Pacific Mall Dehradun', subtitle: 'Jakhan, Rajpur Road, Dehradun', lat: 30.3658, lng: 78.0736 },
  { name: 'Rajpur / Sai Mandir', subtitle: 'Old Mussoorie Road, Dehradun', lat: 30.3885, lng: 78.0912 },
  { name: 'Mussoorie Diversion', subtitle: 'Rajpur Road / Canal Road, Dehradun', lat: 30.3782, lng: 78.0825 },
  { name: 'IT Park Dehradun', subtitle: 'Sahastradhara Road, Dehradun', lat: 30.3616, lng: 78.0854 },
  { name: 'Sahastradhara Crossing', subtitle: 'Raipur / Sahastradhara Road, Dehradun', lat: 30.3292, lng: 78.0675 },
  { name: 'Raipur Chowk', subtitle: 'Raipur Road, Dehradun', lat: 30.3082, lng: 78.0915 },
  { name: 'Miyanwala', subtitle: 'Haridwar Road, Dehradun', lat: 30.2755, lng: 78.0890 },
  { name: 'Harrawala', subtitle: 'Haridwar Road, Dehradun', lat: 30.2638, lng: 78.1065 },
  { name: 'Doiwala', subtitle: 'Dehradun–Haridwar Highway', lat: 30.1782, lng: 78.1172 },
  { name: 'Rishikesh ISBT', subtitle: 'Adarsh Gram, Rishikesh, Uttarakhand', lat: 30.1129, lng: 78.2957 }
];

function compactText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function matchLocalPlaces(query) {
  const normQ = normalizeText(query);
  const compQ = compactText(query);
  if (!normQ) return [];

  const tokens = normQ.split(' ').filter(Boolean);
  const scored = [];

  for (const place of DEHRADUN_PLACES) {
    const haystack = normalizeText(`${place.name} ${place.subtitle}`);
    const compHay = compactText(`${place.name} ${place.subtitle}`);
    const compName = compactText(place.name);

    let score = 0;
    if (compName.startsWith(compQ)) score += 100;
    else if (compName.includes(compQ)) score += 70;
    else if (compHay.includes(compQ)) score += 50;
    else {
      const matchedTokens = tokens.filter((t) => haystack.includes(t) || compHay.includes(t));
      if (matchedTokens.length === tokens.length) score += 40;
      else if (matchedTokens.length > 0) score += matchedTokens.length * 15;
    }

    if (score > 0) {
      scored.push({
        place: {
          id: `local_${compactText(place.name)}`,
          name: place.name,
          subtitle: place.subtitle,
          display_name: `${place.name}, ${place.subtitle}`,
          lat: place.lat,
          lng: place.lng,
          source: 'dehradun_index'
        },
        score
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.place);
}

function formatNominatimItem(item) {
  const parts = String(item.display_name || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const primary = item.name && item.name.trim() ? item.name.trim() : (parts[0] || 'Selected Place');
  const subtitleParts = parts.filter((p, idx) => !(idx === 0 && p.toLowerCase() === primary.toLowerCase())).slice(0, 4);
  const subtitle = subtitleParts.join(', ') || 'Dehradun, Uttarakhand';

  return {
    id: `osm_${item.place_id}`,
    name: primary,
    subtitle,
    display_name: `${primary}, ${subtitle}`,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    source: 'nominatim'
  };
}

async function queryNominatim(query, bounded = true) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      addressdetails: '1',
      countrycodes: 'in',
      viewbox: DEHRADUN_VIEWBOX,
      bounded: bounded ? '1' : '0',
      limit: '8'
    });

    const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: {
        'User-Agent': 'CampusCarpoolGEHU/1.0 (gehu-dehradun-carpool)',
        'Accept-Language': 'en'
      },
      signal: controller.signal
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => item.lat && item.lon)
      .map(formatNominatimItem);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPlaces(rawQuery) {
  const q = String(rawQuery || '').trim();
  if (q.length < 2) return [];

  const cacheKey = normalizeText(q);
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.places;
  }

  const localMatches = matchLocalPlaces(q);

  let osmMatches = await queryNominatim(q, true);

  if (osmMatches.length === 0 && localMatches.length === 0 && !/dehradun/i.test(q)) {
    osmMatches = await queryNominatim(`${q}, Dehradun`, true);
  }

  const CAMPUS_LAT = 30.2704;
  const CAMPUS_LNG = 77.9944;
  osmMatches = osmMatches.filter(
    (p) => haversineMeters(p.lat, p.lng, CAMPUS_LAT, CAMPUS_LNG) <= 55000
  );

  const merged = [];
  const pushUnique = (candidate) => {
    if (!Number.isFinite(candidate.lat) || !Number.isFinite(candidate.lng)) return;
    const duplicate = merged.some((existing) =>
      compactText(existing.name) === compactText(candidate.name) &&
      haversineMeters(existing.lat, existing.lng, candidate.lat, candidate.lng) < 250
    );
    if (!duplicate) {
      merged.push(candidate);
    }
  };

  if (osmMatches.length < 2) {
    localMatches.forEach(pushUnique);
    osmMatches.forEach(pushUnique);
  } else {
    osmMatches.forEach(pushUnique);
    localMatches.forEach(pushUnique);
  }

  const finalResults = merged.slice(0, 8);

  if (searchCache.size > 200) {
    const oldestKey = searchCache.keys().next().value;
    searchCache.delete(oldestKey);
  }
  searchCache.set(cacheKey, { ts: Date.now(), places: finalResults });

  return finalResults;
}
