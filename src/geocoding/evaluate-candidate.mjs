import {
  normalizeComparable,
  normalizeHouseNumber,
  normalizeMunicipality,
  normalizePostalCode,
  parseAddressParts
} from "./query.mjs";

const STRONG_TYPES = new Set(["building", "house", "address", "restaurant", "cafe", "bar", "pub", "fast_food", "bakery", "shop", "commercial"]);
const WEAK_TYPES = new Set(["road", "suburb", "village", "town", "city", "municipality", "county", "administrative"]);

export function evaluateCandidate(record, candidate, context = {}) {
  const reasons = [];
  const warnings = [];
  let score = 0;

  const expected = parseAddressParts(record.addressCandidates?.[context.addressCandidateIndex ?? 0]?.formatted ?? "");
  const countryMatches = normalizeComparable(candidate.address?.countryCode) === "se";
  if (countryMatches) {
    score += 15;
    reasons.push("Country matches Sweden");
  } else {
    score -= 35;
    warnings.push("Country mismatch");
  }

  const expectedMunicipality = normalizeMunicipality(record.cityOrMunicipality);
  const returnedMunicipalities = [
    candidate.address?.municipality,
    candidate.address?.locality
  ].map(normalizeMunicipality).filter(Boolean);
  const municipalityMatches = returnedMunicipalities.includes(expectedMunicipality);
  if (municipalityMatches) {
    score += 25;
    reasons.push("Municipality or locality matches");
  } else {
    score -= 35;
    warnings.push(`Municipality mismatch: expected ${record.cityOrMunicipality || "unknown"}, got ${candidate.address?.municipality || candidate.address?.locality || "unknown"}`);
  }

  const expectedPostalCode = normalizePostalCode(expected.postalCode);
  const returnedPostalCode = normalizePostalCode(candidate.address?.postalCode);
  if (expectedPostalCode && returnedPostalCode && expectedPostalCode === returnedPostalCode) {
    score += 20;
    reasons.push("Postal code matches");
  } else if (expectedPostalCode && returnedPostalCode) {
    score -= 12;
    warnings.push("Postal code mismatch");
  } else if (expectedPostalCode) {
    warnings.push("Provider returned no postal code");
  }

  const expectedRoad = normalizeComparable(expected.road);
  const returnedRoad = normalizeComparable(candidate.address?.road);
  const streetMatches = expectedRoad && returnedRoad && expectedRoad === returnedRoad;
  if (streetMatches) {
    score += 22;
    reasons.push("Street matches");
  } else if (expectedRoad && returnedRoad) {
    score -= 20;
    warnings.push("Street mismatch");
  } else if (expectedRoad) {
    warnings.push("Provider returned no street");
  }

  const expectedHouseNumber = normalizeHouseNumber(expected.houseNumber);
  const returnedHouseNumber = normalizeHouseNumber(candidate.address?.houseNumber);
  if (expectedHouseNumber && returnedHouseNumber && expectedHouseNumber === returnedHouseNumber) {
    score += 18;
    reasons.push("House number matches");
  } else if (expectedHouseNumber && returnedHouseNumber) {
    score -= 15;
    warnings.push("House number mismatch");
  } else if (expectedHouseNumber) {
    score -= 4;
    warnings.push("Provider returned no house number");
  } else {
    reasons.push("No conventional house number expected");
  }

  const typeStrength = classifyResultType(candidate.matchType);
  if (typeStrength === "strong") {
    score += 10;
    reasons.push("Result type is address-like");
  } else if (typeStrength === "weak") {
    score -= 25;
    warnings.push("Result appears to be a broad place or centroid");
  }

  const businessSimilarity = bestBusinessNameSimilarity(record, candidate);
  if (businessSimilarity >= 0.72) {
    score += 8;
    reasons.push("Business name is similar");
  } else if (businessSimilarity > 0 && businessSimilarity < 0.35) {
    warnings.push("Business name similarity is weak");
  }

  const ambiguousSource = record.business?.status !== "VERIFIED";
  const multipleAddresses = (record.addressCandidates?.length ?? 0) > 1;
  const similarlyPlausible = context.hasSimilarlyPlausibleCandidates === true;
  if (ambiguousSource) {
    warnings.push("Source record is ambiguous and requires review");
  }
  if (multipleAddresses) {
    warnings.push("Record has multiple address candidates and requires review");
  }
  if (similarlyPlausible) {
    warnings.push("Multiple candidates are similarly plausible");
  }

  score = clamp(score, 0, 100);

  let confidence = "LOW";
  if (
    countryMatches &&
    municipalityMatches &&
    streetMatches &&
    expectedHouseNumber &&
    returnedHouseNumber === expectedHouseNumber &&
    typeStrength === "strong"
  ) {
    confidence = "HIGH";
  } else if (
    countryMatches &&
    municipalityMatches &&
    streetMatches &&
    typeStrength === "strong" &&
    (!expectedHouseNumber || !returnedHouseNumber)
  ) {
    confidence = "MEDIUM";
  } else if (score >= 70 && countryMatches && municipalityMatches) {
    confidence = "MEDIUM";
  }

  if (!countryMatches || !municipalityMatches || typeStrength === "weak" || (expectedRoad && returnedRoad && !streetMatches)) {
    confidence = "LOW";
  }

  const needsReview = confidence !== "HIGH" || ambiguousSource || multipleAddresses || similarlyPlausible;

  return {
    confidence,
    score,
    needsReview,
    reasons,
    warnings
  };
}

export function markSimilarlyPlausibleCandidates(evaluatedCandidates, threshold = 8) {
  if (evaluatedCandidates.length < 2) {
    return evaluatedCandidates;
  }

  const sorted = [...evaluatedCandidates].sort((a, b) => b.evaluation.score - a.evaluation.score);
  if (sorted[0].evaluation.score - sorted[1].evaluation.score > threshold) {
    return evaluatedCandidates;
  }

  return evaluatedCandidates.map((entry) => {
    if (entry.evaluation.score < sorted[1].evaluation.score - threshold) {
      return entry;
    }

    return {
      ...entry,
      evaluation: {
        ...entry.evaluation,
        needsReview: true,
        warnings: [...entry.evaluation.warnings, "Multiple candidates are similarly plausible"]
      }
    };
  });
}

function classifyResultType(type) {
  const normalized = normalizeComparable(type);
  if (STRONG_TYPES.has(normalized)) {
    return "strong";
  }
  if (WEAK_TYPES.has(normalized)) {
    return "weak";
  }
  return "neutral";
}

function bestBusinessNameSimilarity(record, candidate) {
  const expectedNames = [
    record.business?.officialName,
    record.source?.extractedName
  ].map(normalizeComparable).filter(Boolean);
  const returnedNames = [
    candidate.name,
    candidate.displayName
  ].map(normalizeComparable).filter(Boolean);

  let best = 0;
  for (const expected of expectedNames) {
    for (const returned of returnedNames) {
      best = Math.max(best, tokenSimilarity(expected, returned));
    }
  }
  return best;
}

function tokenSimilarity(a, b) {
  const left = new Set(a.split(" ").filter((token) => token.length > 1));
  const right = new Set(b.split(" ").filter((token) => token.length > 1));
  if (left.size === 0 || right.size === 0) {
    return 0;
  }

  const intersection = [...left].filter((token) => right.has(token)).length;
  const union = new Set([...left, ...right]).size;
  return intersection / union;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
