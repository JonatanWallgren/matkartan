import fs from "node:fs/promises";
import path from "node:path";

export const authoritativeSourcePath = path.resolve("data/source/matkartan-enriched-best-guess.json");
const outputPath = path.resolve("data/public/places.json");

export async function buildPublicData({ input = authoritativeSourcePath, output = outputPath, logger = console } = {}) {
  const raw = await fs.readFile(input, "utf8");
  const dataset = JSON.parse(raw);
  const records = getRecords(dataset);
  const skipped = [];
  const places = [];

  for (const record of records) {
    const exclusionReason = exclusionReasonForRecord(record);
    if (exclusionReason) {
      skipped.push({ record, reason: exclusionReason });
      logger.warn?.(`Warning: skipped "${record.recordId ?? "missing-id"}"${record.officialName ? ` (${record.officialName})` : ""} because ${exclusionReason}.`);
      continue;
    }

    places.push(toPublicPlace(record));
  }

  places.sort(comparePlaces);

  const payload = {
    schemaVersion: 1,
    places
  };

  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, `${JSON.stringify(payload, null, 2)}\n`);
  printSummary(logger, places.length, skipped);
  return { ...payload, skipped };
}

export function getRecords(dataset) {
  if (Array.isArray(dataset)) {
    return dataset;
  }

  if (Array.isArray(dataset?.records)) {
    return dataset.records;
  }

  throw new Error("Authoritative dataset must be an array or contain a records array.");
}

export function exclusionReasonForRecord(record) {
  if (String(record.decision ?? "").toUpperCase() === "REJECTED") {
    return "it is explicitly rejected";
  }

  if (record.latitude === null || record.latitude === undefined) {
    return "latitude was missing";
  }

  if (record.longitude === null || record.longitude === undefined) {
    return "longitude was missing";
  }

  if (!Number.isFinite(record.latitude) || record.latitude < -90 || record.latitude > 90) {
    return "latitude was invalid";
  }

  if (!Number.isFinite(record.longitude) || record.longitude < -180 || record.longitude > 180) {
    return "longitude was invalid";
  }

  return null;
}

export function toPublicPlace(record) {
  const id = String(record.recordId);
  const officialName = stringOrNull(record.officialName) ?? id;
  const address = stringOrNull(record.address) ?? "";
  const cityOrMunicipality = stringOrNull(record.cityOrMunicipality) ?? "";
  const researchConfidence = normalizeConfidence(record.researchConfidence);

  return {
    id,
    officialName,
    address,
    cityOrMunicipality,
    latitude: record.latitude,
    longitude: record.longitude,
    decision: stringOrNull(record.decision),
    researchConfidence,
    coordinateSource: stringOrNull(record.coordinateSource),
    notes: stringOrNull(record.notes),
    sources: normalizeSources(record.sources),
    searchText: createSearchText({
      officialName,
      address,
      cityOrMunicipality,
      notes: stringOrNull(record.notes),
      researchConfidence
    })
  };
}

function normalizeConfidence(value) {
  const normalized = String(value ?? "UNKNOWN").toUpperCase();
  return ["HIGH", "MEDIUM", "LOW"].includes(normalized) ? normalized : "UNKNOWN";
}

function normalizeSources(sources) {
  if (!Array.isArray(sources)) {
    return [];
  }

  return sources
    .filter((source) => source && typeof source === "object")
    .map((source) => ({
      type: stringOrNull(source.type),
      url: stringOrNull(source.url)
    }))
    .filter((source) => source.url);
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

function comparePlaces(a, b) {
  return (
    a.officialName.localeCompare(b.officialName, "sv-SE") ||
    a.id.localeCompare(b.id, "sv-SE")
  );
}

function printSummary(logger, includedCount, skipped) {
  logger.log?.(`Built ${includedCount} public places.`);
  if (skipped.length === 0) {
    logger.log?.("Skipped 0 records.");
    return;
  }

  const counts = new Map();
  for (const item of skipped) {
    counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
  }

  logger.log?.(`Skipped ${skipped.length} records:`);
  for (const [reason, count] of [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, "sv-SE"))) {
    logger.log?.(`- ${count} ${reason}`);
  }
}

function stringOrNull(value) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildPublicData().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
