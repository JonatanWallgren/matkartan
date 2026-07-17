import fs from "node:fs/promises";
import path from "node:path";
import { GeocodingCache } from "../src/geocoding/cache.mjs";
import { evaluateCandidate, markSimilarlyPlausibleCandidates } from "../src/geocoding/evaluate-candidate.mjs";
import { isEligibleForGeocoding } from "../src/geocoding/eligibility.mjs";
import { NominatimGeocoder } from "../src/geocoding/providers/nominatim-geocoder.mjs";
import { buildAddressQuery } from "../src/geocoding/query.mjs";

const sourcePath = path.resolve("data/source/restaurants.researched.json");
const resultsPath = path.resolve("data/working/geocoding-results.json");

export async function geocodeRecords(options = {}) {
  const dataset = JSON.parse(await fs.readFile(options.sourcePath ?? sourcePath, "utf8"));
  const existingResults = await readJsonIfExists(options.resultsPath ?? resultsPath, {
    schemaVersion: 1,
    provider: "nominatim",
    records: []
  });

  const cache = options.cache ?? new GeocodingCache();
  const provider = options.provider ?? new NominatimGeocoder();
  const recordsById = new Map(existingResults.records.map((record) => [record.recordId, record]));
  const records = selectRecords(dataset.places, options);
  const now = new Date().toISOString().slice(0, 10);

  for (const record of records) {
    const addressCandidateIndex = Number(options.addressCandidateIndex ?? 0);
    const query = buildAddressQuery(record, addressCandidateIndex);
    const cacheOptions = { limit: options.providerLimit ?? 5, countryCodes: "se" };
    const cacheKey = cache.key(provider.provider, query, cacheOptions);
    const cached = options.force ? null : await cache.read(cacheKey);

    let candidates;
    let status;
    let error = null;

    try {
      if (cached) {
        candidates = cached.normalizedCandidates;
      } else {
        candidates = await provider.geocode(query, cacheOptions);
        await cache.write(cacheKey, {
          schemaVersion: 1,
          provider: provider.provider,
          query,
          options: cacheOptions,
          fetchedAt: new Date().toISOString(),
          normalizedCandidates: candidates
        });
      }

      status = candidates.length > 0 ? "CANDIDATES_FOUND" : "NO_RESULTS";
    } catch (caught) {
      candidates = [];
      status = "REQUEST_FAILED";
      error = caught.message;
    }

    const evaluated = markSimilarlyPlausibleCandidates(candidates.map((candidate) => ({
      candidate,
      evaluation: evaluateCandidate(record, candidate, { addressCandidateIndex })
    })));

    recordsById.set(record.id, {
      recordId: record.id,
      query,
      addressCandidateIndex,
      checkedAt: now,
      candidates: evaluated,
      status: evaluated.some((entry) => entry.evaluation.needsReview) && status === "CANDIDATES_FOUND" ? "NEEDS_REVIEW" : status,
      ...(error ? { error } : {})
    });
  }

  const payload = {
    schemaVersion: 1,
    provider: provider.provider,
    records: [...recordsById.values()].sort((a, b) => a.recordId.localeCompare(b.recordId, "sv-SE"))
  };

  await writeJsonAtomic(options.resultsPath ?? resultsPath, payload);
  return payload;
}

function selectRecords(places, options) {
  let records = places.filter((record) => isEligibleForGeocoding(record, options));

  if (options.recordId) {
    records = records.filter((record) => record.id === options.recordId);
    if (records.length === 0) {
      throw new Error(`No eligible record found for ${options.recordId}.`);
    }
  }

  if (Number.isFinite(options.limit)) {
    records = records.slice(0, options.limit);
  }

  return records;
}

async function readJsonIfExists(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

async function writeJsonAtomic(filePath, payload) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`);
  await fs.rename(tempPath, filePath);
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--record") {
      options.recordId = argv[++index];
    } else if (arg === "--limit") {
      options.limit = Number(argv[++index]);
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--include-ambiguous") {
      options.includeAmbiguous = true;
    } else if (arg === "--include-not-found") {
      options.includeNotFound = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  geocodeRecords(parseArgs(process.argv.slice(2)))
    .then((payload) => {
      console.log(`Wrote ${payload.records.length} geocoding result records.`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
