const DEFAULT_BASE_URL = "https://nominatim.openstreetmap.org/search";
const DEFAULT_USER_AGENT = "Matkartan geocoding pipeline (development; set NOMINATIM_USER_AGENT and NOMINATIM_EMAIL)";

export class NominatimGeocoder {
  constructor(options = {}) {
    this.provider = "nominatim";
    this.baseUrl = options.baseUrl ?? process.env.NOMINATIM_BASE_URL ?? DEFAULT_BASE_URL;
    this.email = options.email ?? process.env.NOMINATIM_EMAIL ?? process.env.MATKARTAN_GEOCODER_EMAIL ?? null;
    this.userAgent = options.userAgent ?? process.env.NOMINATIM_USER_AGENT ?? process.env.MATKARTAN_GEOCODER_USER_AGENT ?? DEFAULT_USER_AGENT;
    this.lastRequestAt = 0;
  }

  async geocode(query, options = {}) {
    await this.waitForRateLimit();

    const url = new URL(this.baseUrl);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(options.limit ?? 5));
    url.searchParams.set("countrycodes", options.countryCodes ?? "se");
    if (this.email) {
      url.searchParams.set("email", this.email);
    }

    const response = await fetch(url, {
      headers: {
        "User-Agent": this.userAgent,
        "Accept": "application/json"
      }
    });

    this.lastRequestAt = Date.now();

    if (!response.ok) {
      throw new Error(`Nominatim request failed with ${response.status}.`);
    }

    const raw = await response.json();
    return raw.map((result) => normalizeNominatimCandidate(result));
  }

  async waitForRateLimit() {
    const elapsed = Date.now() - this.lastRequestAt;
    const remaining = 1100 - elapsed;
    if (this.lastRequestAt > 0 && remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  }
}

export function normalizeNominatimCandidate(result) {
  const address = result.address ?? {};

  return {
    provider: "nominatim",
    providerId: `${result.osm_type ?? "unknown"}/${result.osm_id ?? result.place_id}`,
    latitude: Number.parseFloat(result.lat),
    longitude: Number.parseFloat(result.lon),
    displayName: result.display_name ?? "",
    name: result.name ?? address.amenity ?? address.shop ?? address.building ?? null,
    address: {
      road: address.road ?? address.pedestrian ?? address.footway ?? address.path ?? null,
      houseNumber: address.house_number ?? null,
      postalCode: address.postcode ?? null,
      locality: address.city ?? address.town ?? address.village ?? address.hamlet ?? address.suburb ?? null,
      municipality: address.municipality ?? address.city ?? address.town ?? null,
      county: address.county ?? null,
      countryCode: address.country_code ?? null
    },
    matchType: result.type ?? result.class ?? null,
    rawImportance: Number.isFinite(Number(result.importance)) ? Number(result.importance) : null,
    raw: result
  };
}
