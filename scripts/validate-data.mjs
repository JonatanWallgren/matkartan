import fs from "node:fs/promises";
import path from "node:path";
import { exclusionReasonForRecord, getRecords, authoritativeSourcePath } from "./build-public-data.mjs";

const defaultResultsPath = path.resolve("data/working/geocoding-results.json");
const defaultDecisionsPath = path.resolve("data/working/geocoding-decisions.json");

const VALID_CONFIDENCE = new Set(["HIGH", "MEDIUM", "LOW"]);
const VALID_DECISIONS = new Set(["ACCEPTED", "REJECTED", "DEFERRED"]);

export async function validateDataFile(filePath = authoritativeSourcePath) {
  const raw = await fs.readFile(filePath, "utf8");
  const dataset = JSON.parse(raw);
  const result = validateDataset(dataset);
  const workflowResult = await validateGeocodingWorkflow(dataset);
  return {
    errors: [...result.errors, ...workflowResult.errors],
    warnings: [...result.warnings, ...workflowResult.warnings]
  };
}

export function validateDataset(dataset) {
  const errors = [];
  const warnings = [];
  let records;

  try {
    records = getRecords(dataset);
  } catch (error) {
    return {
      errors: [error.message],
      warnings
    };
  }

  const ids = new Set();

  for (const [index, record] of records.entries()) {
    const id = record?.recordId;
    const label = id ? `record ${id}` : `record at index ${index}`;

    if (!id || typeof id !== "string") {
      errors.push(`${label}: missing stable recordId.`);
    } else if (ids.has(id)) {
      errors.push(`${label}: duplicate recordId.`);
    } else {
      ids.add(id);
    }

    if (!record?.officialName) {
      warnings.push(`${label}: missing officialName.`);
    }

    if (record.researchConfidence !== undefined && !VALID_CONFIDENCE.has(record.researchConfidence)) {
      errors.push(`${label}: invalid researchConfidence "${record.researchConfidence}".`);
    }

    const hasLatitude = record.latitude !== null && record.latitude !== undefined;
    const hasLongitude = record.longitude !== null && record.longitude !== undefined;
    if (hasLatitude !== hasLongitude) {
      errors.push(`${label}: latitude and longitude must be provided together.`);
    }

    if (hasLatitude) {
      if (!Number.isFinite(record.latitude) || record.latitude < -90 || record.latitude > 90) {
        errors.push(`${label}: latitude is out of range.`);
      }

      if (!Number.isFinite(record.longitude) || record.longitude < -180 || record.longitude > 180) {
        errors.push(`${label}: longitude is out of range.`);
      }

      if (!record.coordinateSource) {
        warnings.push(`${label}: coordinates are present but coordinateSource is missing.`);
      }
    }

    if (String(record.decision).toUpperCase() === "ACCEPTED" && (!hasLatitude || !hasLongitude)) {
      warnings.push(`${label}: accepted record has no coordinates.`);
    }

    if (record.researchConfidence === "LOW" && !record.notes) {
      warnings.push(`${label}: LOW confidence record has no explanatory notes.`);
    }

    if (record.sources !== undefined && !Array.isArray(record.sources)) {
      errors.push(`${label}: sources must be an array when present.`);
    }

    validateSources(label, record.sources, errors, warnings);

    if (String(record.decision).toUpperCase() === "REJECTED" && !exclusionReasonForRecord(record)) {
      errors.push(`${label}: rejected record would be included in public payload.`);
    }
  }

  return { errors, warnings };
}

export async function validateGeocodingWorkflow(dataset, options = {}) {
  const errors = [];
  const warnings = [];
  const results = await readJsonIfExists(options.resultsPath ?? defaultResultsPath);
  const decisions = await readJsonIfExists(options.decisionsPath ?? defaultDecisionsPath);

  if (!results && !decisions) {
    return { errors, warnings };
  }

  const sourceIds = new Set(getRecords(dataset).map((record) => record.recordId));
  const resultRecords = new Map((results?.records ?? []).map((record) => [record.recordId, record]));

  for (const record of results?.records ?? []) {
    const label = `geocoding result ${record.recordId}`;
    if (!sourceIds.has(record.recordId)) {
      errors.push(`${label}: references missing source record.`);
    }
    if (!record.query) {
      errors.push(`${label}: missing query.`);
    }
    for (const [index, entry] of (record.candidates ?? []).entries()) {
      validateCandidateCoordinates(`${label} candidate ${index}`, entry.candidate, errors);
    }
  }

  for (const [recordId, decision] of Object.entries(decisions?.decisions ?? {})) {
    const label = `geocoding decision ${recordId}`;
    if (!sourceIds.has(recordId)) {
      errors.push(`${label}: references missing source record.`);
    }
    if (!VALID_DECISIONS.has(decision.decision)) {
      errors.push(`${label}: invalid decision "${decision.decision}".`);
    }
    if (decision.decision !== "ACCEPTED") {
      continue;
    }

    const resultRecord = resultRecords.get(recordId);
    if (!resultRecord) {
      errors.push(`${label}: accepted decision has no result record.`);
      continue;
    }

    const candidateEntry = resultRecord.candidates?.[decision.candidateIndex];
    if (!candidateEntry) {
      errors.push(`${label}: accepted candidate index is out of range.`);
      continue;
    }

    if (!decision.reviewedAt) {
      errors.push(`${label}: accepted decision is missing reviewedAt.`);
    }

    const warningsText = candidateEntry.evaluation?.warnings?.join("\n") ?? "";
    if (/Municipality mismatch/i.test(warningsText) && !decision.notes) {
      errors.push(`${label}: municipality mismatch accepted without review notes.`);
    }
  }

  return { errors, warnings };
}

function validateSources(label, sources, errors, warnings) {
  if (!Array.isArray(sources)) {
    return;
  }

  for (const [index, source] of sources.entries()) {
    if (!source?.url) {
      warnings.push(`${label}: source ${index} has no URL.`);
      continue;
    }

    try {
      const url = new URL(source.url);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        errors.push(`${label}: source ${index} URL must use https: or tolerated http:.`);
      }
    } catch {
      errors.push(`${label}: source ${index} URL is invalid.`);
    }
  }
}

function validateCandidateCoordinates(label, candidate, errors) {
  if (!candidate) {
    errors.push(`${label}: missing candidate.`);
    return;
  }

  if (!Number.isFinite(candidate.latitude) || candidate.latitude < -90 || candidate.latitude > 90) {
    errors.push(`${label}: latitude is out of range.`);
  }

  if (!Number.isFinite(candidate.longitude) || candidate.longitude < -180 || candidate.longitude > 180) {
    errors.push(`${label}: longitude is out of range.`);
  }
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await validateDataFile();

  for (const warning of result.warnings) {
    console.warn(`Warning: ${warning}`);
  }

  if (result.errors.length > 0) {
    for (const error of result.errors) {
      console.error(`Error: ${error}`);
    }
    process.exitCode = 1;
  }
}
