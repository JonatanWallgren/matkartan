import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildPublicData } from "../scripts/build-public-data.mjs";

test("builds deterministic public data and warns for skipped records", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "matkartan-public-data-"));
  const input = path.join(dir, "source.json");
  const output = path.join(dir, "places.json");
  const warnings = [];
  const logs = [];

  await fs.writeFile(input, `${JSON.stringify({
    records: [
      record({ recordId: "medium", officialName: "Medium", researchConfidence: "MEDIUM" }),
      record({ recordId: "low", officialName: "Low", researchConfidence: "LOW" }),
      record({ recordId: "alpha", officialName: "Alpha" }),
      record({ recordId: "missing", latitude: null }),
      record({ recordId: "bad-lat", latitude: 100 }),
      record({ recordId: "bad-lng", longitude: 200 }),
      record({ recordId: "rejected", decision: "REJECTED" }),
      record({ recordId: "optional", officialName: "Optional", sources: undefined, notes: undefined })
    ]
  }, null, 2)}\n`);

  const result = await buildPublicData({
    input,
    output,
    logger: {
      warn(message) {
        warnings.push(message);
      },
      log(message) {
        logs.push(message);
      }
    }
  });

  assert.deepEqual(result.places.map((place) => place.id), ["alpha", "low", "medium", "optional"]);
  assert.equal(result.places.find((place) => place.id === "medium").researchConfidence, "MEDIUM");
  assert.equal(result.places.find((place) => place.id === "low").researchConfidence, "LOW");
  assert.equal(result.places.find((place) => place.id === "optional").sources.length, 0);
  assert.match(warnings.join("\n"), /missing.*latitude was missing/);
  assert.match(warnings.join("\n"), /bad-lat.*latitude was invalid/);
  assert.match(warnings.join("\n"), /bad-lng.*longitude was invalid/);
  assert.match(warnings.join("\n"), /rejected.*explicitly rejected/);
  assert.match(logs.join("\n"), /Built 4 public places/);
});

function record(overrides = {}) {
  return {
    recordId: "valid",
    decision: "ACCEPTED",
    officialName: "Valid",
    address: "Testgatan 1",
    cityOrMunicipality: "Stockholm",
    latitude: 59.3,
    longitude: 18.0,
    coordinateSource: "researched",
    researchConfidence: "HIGH",
    sources: [{ type: "official", url: "https://example.com" }],
    notes: "Note.",
    ...overrides
  };
}
