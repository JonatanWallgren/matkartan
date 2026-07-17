export function buildAddressQuery(record, addressCandidateIndex = 0) {
  const address = record.addressCandidates?.[addressCandidateIndex]?.formatted;

  if (!address) {
    throw new Error(`Record ${record.id} has no address candidate at index ${addressCandidateIndex}.`);
  }

  return normalizeQuery(`${address}, ${record.cityOrMunicipality}, Sweden`);
}

export function normalizeQuery(value) {
  return String(value)
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/,+/g, ",")
    .trim();
}

export function parseAddressParts(value) {
  const text = normalizeWhitespace(value);
  const postalCodeMatch = text.match(/\b(\d{3})\s?(\d{2})\b/);
  const postalCode = postalCodeMatch ? `${postalCodeMatch[1]}${postalCodeMatch[2]}` : null;
  const beforePostalCode = postalCodeMatch ? text.slice(0, postalCodeMatch.index).replace(/,\s*$/, "") : text.split(",")[0];
  const streetHouse = beforePostalCode.split(",")[0].trim();
  const houseNumberMatch = streetHouse.match(/\b(\d+[A-Za-zÅÄÖåäö]?(?:[-–]\d+[A-Za-zÅÄÖåäö]?)?)\b/);
  const houseNumber = houseNumberMatch ? normalizeHouseNumber(houseNumberMatch[1]) : null;
  const road = houseNumberMatch
    ? streetHouse.slice(0, houseNumberMatch.index).trim()
    : streetHouse.trim();

  return {
    road: road || null,
    houseNumber,
    postalCode
  };
}

export function normalizePostalCode(value) {
  if (!value) {
    return null;
  }
  const digits = String(value).replace(/\D/g, "");
  return digits.length === 5 ? digits : null;
}

export function normalizeHouseNumber(value) {
  if (!value) {
    return null;
  }
  return String(value)
    .toLocaleLowerCase("sv-SE")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, "");
}

export function normalizeComparable(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("sv-SE")
    .replace(/&/g, " och ")
    .replace(/[’']/g, "")
    .replace(/[–—-]/g, " ")
    .replace(/\b(st|s:t)\b/g, "sankt")
    .replace(/\b(g|gatan)\b/g, "gatan")
    .replace(/\b(v|vagen)\b/g, "vagen")
    .replace(/[^a-z0-9åäö\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeMunicipality(value) {
  return normalizeComparable(value)
    .replace(/\b(kommun|municipality|city|stad)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeWhitespace(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
