export async function loadPlaces() {
  const response = await fetch(new URL("../../data/public/places.json", import.meta.url));

  if (!response.ok) {
    throw new Error(`Could not load places: ${response.status}`);
  }

  const payload = await response.json();
  const records = Array.isArray(payload) ? payload : payload?.places;

  if (!Array.isArray(records)) {
    throw new Error("Could not load places: malformed public data.");
  }

  return records.map(normalizePublicRecord).filter(Boolean);
}

export function normalizePublicRecord(record, index = 0) {
  const id = stringOrNull(record?.id);
  const latitude = record?.latitude;
  const longitude = record?.longitude;

  if (!id) {
    console.warn(`Skipping public place at index ${index}: missing id.`);
    return null;
  }

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    console.warn(`Skipping public place ${id}: invalid coordinates.`);
    return null;
  }

  const researchConfidence = normalizeConfidence(record.researchConfidence, id);
  const officialName = stringOrNull(record.officialName) ?? id;
  const address = stringOrNull(record.address) ?? "Adress saknas";
  const cityOrMunicipality = stringOrNull(record.cityOrMunicipality) ?? "";
  const notes = stringOrNull(record.notes);

  return {
    id,
    officialName,
    address,
    cityOrMunicipality,
    latitude,
    longitude,
    decision: stringOrNull(record.decision),
    researchConfidence,
    coordinateSource: stringOrNull(record.coordinateSource),
    notes,
    sources: Array.isArray(record.sources) ? record.sources.filter(isUsableSource) : [],
    searchText: stringOrNull(record.searchText) ?? createSearchText({ officialName, address, cityOrMunicipality, notes, researchConfidence })
  };
}

function normalizeConfidence(value, id) {
  const normalized = String(value ?? "UNKNOWN").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(normalized)) {
    return normalized;
  }

  console.warn(`Public place ${id} has unknown researchConfidence.`);
  return "UNKNOWN";
}

function isUsableSource(source) {
  if (!source?.url) {
    return false;
  }

  try {
    const url = new URL(source.url);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function createSearchText(place) {
  return [
    place.officialName,
    place.address,
    place.cityOrMunicipality,
    place.notes,
    place.researchConfidence
  ].map((value) => String(value ?? "").toLocaleLowerCase("sv-SE")).join(" ");
}

function stringOrNull(value) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}
