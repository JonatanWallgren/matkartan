import fs from "node:fs/promises";
import path from "node:path";

const sourcePath = path.resolve("data/source/restaurants.researched.json");
const resultsPath = path.resolve("data/working/geocoding-results.json");
const decisionsPath = path.resolve("data/working/geocoding-decisions.json");
const outputPath = path.resolve("data/working/restaurants.geocoded.json");

export async function applyGeocodingDecisions(options = {}) {
  const source = JSON.parse(await fs.readFile(options.sourcePath ?? sourcePath, "utf8"));
  const results = JSON.parse(await fs.readFile(options.resultsPath ?? resultsPath, "utf8"));
  const decisions = await readJsonIfExists(options.decisionsPath ?? decisionsPath, {
    schemaVersion: 1,
    decisions: {}
  });

  const resultsById = new Map(results.records.map((record) => [record.recordId, record]));
  const applied = [];

  const enriched = {
    ...source,
    generatedAt: new Date().toISOString().slice(0, 10),
    generatedFrom: {
      source: "data/source/restaurants.researched.json",
      results: "data/working/geocoding-results.json",
      decisions: "data/working/geocoding-decisions.json"
    },
    places: source.places.map((place) => {
      const decision = decisions.decisions[place.id];
      if (decision?.decision !== "ACCEPTED") {
        return place;
      }

      const resultRecord = resultsById.get(place.id);
      const candidateEntry = resultRecord?.candidates?.[decision.candidateIndex];
      if (!candidateEntry) {
        throw new Error(`Accepted decision for ${place.id} references a missing candidate.`);
      }

      const candidate = candidateEntry.candidate;
      applied.push(place.id);

      return {
        ...place,
        location: {
          latitude: candidate.latitude,
          longitude: candidate.longitude,
          status: "VERIFIED",
          source: candidate.provider,
          sourceId: candidate.providerId,
          matchQuality: normalizeMatchQuality(candidate.matchType),
          checkedAt: decision.reviewedAt,
          manuallyVerified: true,
          verificationNotes: decision.notes || "Accepted through geocoding review."
        }
      };
    })
  };

  await writeJsonAtomic(options.outputPath ?? outputPath, enriched);
  return { applied, outputPath: options.outputPath ?? outputPath };
}

function normalizeMatchQuality(matchType) {
  return String(matchType ?? "UNKNOWN").toLocaleUpperCase("sv-SE").replace(/[^A-Z0-9]+/g, "_");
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

if (import.meta.url === `file://${process.argv[1]}`) {
  applyGeocodingDecisions()
    .then((result) => console.log(`Applied ${result.applied.length} decisions to ${result.outputPath}.`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
