import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCandidate, markSimilarlyPlausibleCandidates } from "../src/geocoding/evaluate-candidate.mjs";

function record(overrides = {}) {
  return {
    id: "frank",
    source: {
      extractedName: "Frank — Västerås"
    },
    business: {
      officialName: "Frank Bistro",
      status: "VERIFIED"
    },
    addressCandidates: [
      {
        formatted: "Stora Torget 3, 722 15 Västerås"
      }
    ],
    cityOrMunicipality: "Västerås",
    ...overrides
  };
}

function candidate(overrides = {}) {
  return {
    provider: "nominatim",
    providerId: "node/1",
    latitude: 59.611,
    longitude: 16.545,
    displayName: "Frank Bistro, Stora Torget 3, 722 15 Västerås, Sweden",
    name: "Frank Bistro",
    address: {
      road: "Stora Torget",
      houseNumber: "3",
      postalCode: "722 15",
      locality: "Västerås",
      municipality: "Västerås",
      county: "Västmanland",
      countryCode: "se"
    },
    matchType: "restaurant",
    rawImportance: 0.7,
    raw: {},
    ...overrides
  };
}

test("exact address and municipality match is high confidence", () => {
  const result = evaluateCandidate(record(), candidate());
  assert.equal(result.confidence, "HIGH");
  assert.equal(result.needsReview, false);
  assert.match(result.reasons.join("\n"), /Municipality or locality matches/);
  assert.match(result.reasons.join("\n"), /House number matches/);
});

test("correct street and municipality with missing house number is medium and needs review", () => {
  const result = evaluateCandidate(record(), candidate({
    address: {
      ...candidate().address,
      houseNumber: null
    }
  }));

  assert.equal(result.confidence, "MEDIUM");
  assert.equal(result.needsReview, true);
  assert.match(result.warnings.join("\n"), /no house number/i);
});

test("similar business name in the wrong municipality is low confidence", () => {
  const result = evaluateCandidate(record(), candidate({
    displayName: "Frank's Gatukök, Hallstahammar, Sweden",
    name: "Frank's Gatukök",
    address: {
      road: "Stora Torget",
      houseNumber: "3",
      postalCode: "734 30",
      locality: "Hallstahammar",
      municipality: "Hallstahammar",
      county: "Västmanland",
      countryCode: "se"
    }
  }));

  assert.equal(result.confidence, "LOW");
  assert.equal(result.needsReview, true);
  assert.match(result.warnings.join("\n"), /Municipality mismatch/);
});

test("correct municipality but street mismatch is low confidence", () => {
  const result = evaluateCandidate(record(), candidate({
    address: {
      ...candidate().address,
      road: "Kopparbergsvägen"
    }
  }));

  assert.equal(result.confidence, "LOW");
  assert.match(result.warnings.join("\n"), /Street mismatch/);
});

test("municipality centre result is low confidence", () => {
  const result = evaluateCandidate(record(), candidate({
    displayName: "Västerås kommun, Sweden",
    name: "Västerås kommun",
    address: {
      road: null,
      houseNumber: null,
      postalCode: null,
      locality: "Västerås",
      municipality: "Västerås",
      county: "Västmanland",
      countryCode: "se"
    },
    matchType: "municipality"
  }));

  assert.equal(result.confidence, "LOW");
  assert.match(result.warnings.join("\n"), /broad place or centroid/);
});

test("rural named property without street number is medium and needs review", () => {
  const ruralRecord = record({
    id: "rural",
    business: {
      officialName: "Hörte Brygga",
      status: "VERIFIED"
    },
    addressCandidates: [{ formatted: "Hörte Hamn, 274 54 Skivarp" }],
    cityOrMunicipality: "Skurup"
  });
  const result = evaluateCandidate(ruralRecord, candidate({
    name: "Hörte Brygga",
    displayName: "Hörte Hamn, 274 54 Skivarp, Skurup, Sweden",
    address: {
      road: "Hörte Hamn",
      houseNumber: null,
      postalCode: "274 54",
      locality: "Skivarp",
      municipality: "Skurup",
      county: "Skåne",
      countryCode: "se"
    },
    matchType: "restaurant"
  }));

  assert.equal(result.confidence, "MEDIUM");
  assert.equal(result.needsReview, true);
  assert.match(result.reasons.join("\n"), /No conventional house number expected/);
});

test("non-Swedish result is low confidence", () => {
  const result = evaluateCandidate(record(), candidate({
    address: {
      ...candidate().address,
      countryCode: "dk"
    }
  }));

  assert.equal(result.confidence, "LOW");
  assert.match(result.warnings.join("\n"), /Country mismatch/);
});

test("multiple similarly plausible candidates force review", () => {
  const first = { candidate: candidate({ providerId: "node/1" }), evaluation: evaluateCandidate(record(), candidate({ providerId: "node/1" })) };
  const second = { candidate: candidate({ providerId: "node/2", rawImportance: 0.69 }), evaluation: evaluateCandidate(record(), candidate({ providerId: "node/2" })) };
  const marked = markSimilarlyPlausibleCandidates([first, second]);

  assert.equal(marked[0].evaluation.needsReview, true);
  assert.match(marked[0].evaluation.warnings.join("\n"), /Multiple candidates/);
});

test("postal-code exact match outweighs minor business-name mismatch", () => {
  const result = evaluateCandidate(record(), candidate({
    name: "Restaurant at Stora Torget",
    displayName: "Restaurant at Stora Torget, Stora Torget 3, 72215 Västerås, Sweden"
  }));

  assert.equal(result.confidence, "HIGH");
  assert.match(result.reasons.join("\n"), /Postal code matches/);
});

test("ambiguous source record with strong candidate still requires review", () => {
  const result = evaluateCandidate(record({
    business: {
      officialName: "Frank Bistro",
      status: "AMBIGUOUS"
    }
  }), candidate());

  assert.equal(result.confidence, "HIGH");
  assert.equal(result.needsReview, true);
  assert.match(result.warnings.join("\n"), /ambiguous/);
});
