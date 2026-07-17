import test from "node:test";
import assert from "node:assert/strict";
import { validateDataset } from "../scripts/validate-data.mjs";

function validRecord(overrides = {}) {
  return {
    recordId: "valid",
    decision: "ACCEPTED",
    officialName: "Valid Place",
    address: "Testgatan 1",
    cityOrMunicipality: "Stockholm",
    latitude: 59.3,
    longitude: 18.0,
    coordinateSource: "researched",
    researchConfidence: "HIGH",
    sources: [{ type: "official", url: "https://example.com" }],
    notes: "Checked manually.",
    ...overrides
  };
}

test("accepts a minimal enriched dataset", () => {
  const result = validateDataset({ records: [validRecord()] });
  assert.deepEqual(result.errors, []);
});

test("duplicate record ID fails", () => {
  const result = validateDataset({ records: [validRecord(), validRecord()] });
  assert.match(result.errors.join("\n"), /duplicate recordId/);
});

test("invalid confidence fails", () => {
  const result = validateDataset({ records: [validRecord({ researchConfidence: "CERTAIN" })] });
  assert.match(result.errors.join("\n"), /invalid researchConfidence/);
});

test("one coordinate without the other fails", () => {
  const result = validateDataset({
    records: [validRecord({ latitude: 59.3, longitude: null })]
  });

  assert.match(result.errors.join("\n"), /provided together/);
});

test("invalid source URL fails", () => {
  const result = validateDataset({
    records: [validRecord({ sources: [{ type: "official", url: "notaurl" }] })]
  });

  assert.match(result.errors.join("\n"), /URL is invalid/);
});

test("accepted coordinate without coordinate source warns", () => {
  const result = validateDataset({ records: [validRecord({ coordinateSource: null })] });
  assert.match(result.warnings.join("\n"), /coordinateSource/);
});

test("LOW confidence without notes warns", () => {
  const result = validateDataset({
    records: [validRecord({ researchConfidence: "LOW", notes: null })]
  });

  assert.match(result.warnings.join("\n"), /LOW confidence/);
});
