import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { GeocodingCache } from "../src/geocoding/cache.mjs";
import { geocodeRecords } from "../scripts/geocode-records.mjs";
import { generateGeocodingReview } from "../scripts/generate-geocoding-review.mjs";
import { applyGeocodingDecisions } from "../scripts/apply-geocoding-decisions.mjs";

test("offline geocoding workflow handles clear, rural, and mismatched candidates", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "matkartan-geocoding-"));
  const sourcePath = path.join(dir, "restaurants.researched.json");
  const resultsPath = path.join(dir, "geocoding-results.json");
  const decisionsPath = path.join(dir, "geocoding-decisions.json");
  const reviewPath = path.join(dir, "geocoding-review.html");
  const enrichedPath = path.join(dir, "restaurants.geocoded.json");

  await fs.writeFile(sourcePath, `${JSON.stringify(dataset(), null, 2)}\n`);

  const results = await geocodeRecords({
    sourcePath,
    resultsPath,
    cache: new GeocodingCache(path.join(dir, "cache")),
    provider: fakeProvider()
  });

  assert.equal(results.records.length, 3);
  assert.equal(results.records.find((record) => record.recordId === "frank").candidates[0].evaluation.confidence, "HIGH");
  assert.equal(results.records.find((record) => record.recordId === "axenrot").candidates[0].evaluation.confidence, "MEDIUM");
  assert.equal(results.records.find((record) => record.recordId === "problem").candidates[0].evaluation.confidence, "LOW");
  assert.match(results.records.find((record) => record.recordId === "problem").candidates[0].evaluation.warnings.join("\n"), /Municipality mismatch/);

  await fs.writeFile(decisionsPath, `${JSON.stringify({
    schemaVersion: 1,
    decisions: {
      frank: {
        decision: "ACCEPTED",
        candidateIndex: 0,
        reviewedAt: "2026-07-16",
        reviewer: null,
        notes: "Address and building checked manually."
      },
      axenrot: {
        decision: "DEFERRED",
        candidateIndex: null,
        reviewedAt: "2026-07-16",
        reviewer: null,
        notes: "Rural property needs manual confirmation."
      }
    }
  }, null, 2)}\n`);

  const review = await generateGeocodingReview({ sourcePath, resultsPath, decisionsPath, outputPath: reviewPath });
  assert.equal(review.count, 3);
  assert.match(await fs.readFile(reviewPath, "utf8"), /Geocoding Review/);

  const applied = await applyGeocodingDecisions({ sourcePath, resultsPath, decisionsPath, outputPath: enrichedPath });
  assert.deepEqual(applied.applied, ["frank"]);

  const enriched = JSON.parse(await fs.readFile(enrichedPath, "utf8"));
  assert.equal(enriched.places.find((place) => place.id === "frank").location.latitude, 59.611);
});

function dataset() {
  return {
    schemaVersion: 1,
    places: [
      place("frank", "Frank Bistro", "Frank — Västerås", "Stora Torget 3, 722 15 Västerås", "Västerås"),
      place("axenrot", "Axenrot & Lorichs Café & Deli", "Axenrot — Kolsva", "Bernshammar, 731 12 Kolsva", "Kolsva"),
      place("problem", "Frank Bistro", "Frank — Västerås", "Stora Torget 4, 722 15 Västerås", "Västerås")
    ]
  };
}

function place(id, officialName, extractedName, address, city) {
  return {
    id,
    source: {
      extractedName,
      thread: null,
      commentUrl: null
    },
    business: {
      officialName,
      status: "VERIFIED",
      website: null,
      notes: "Test record"
    },
    addressCandidates: [{ formatted: address, status: "UNREVIEWED" }],
    cityOrMunicipality: city,
    location: {
      latitude: null,
      longitude: null,
      status: "UNGEOCODED",
      source: null,
      sourceId: null,
      matchQuality: null,
      checkedAt: null,
      manuallyVerified: false,
      verificationNotes: null
    },
    publication: {
      published: true,
      featured: false
    }
  };
}

function fakeProvider() {
  return {
    provider: "fake",
    async geocode(query) {
      if (query.includes("Bernshammar")) {
        return [candidate({
          providerId: "fake/axenrot",
          name: "Axenrot & Lorichs Café & Deli",
          displayName: "Bernshammar, 731 12 Kolsva, Sweden",
          address: {
            road: "Bernshammar",
            houseNumber: null,
            postalCode: "731 12",
            locality: "Kolsva",
            municipality: "Kolsva",
            county: "Västmanland",
            countryCode: "se"
          }
        })];
      }

      const isProblem = query.includes("Stora Torget 4");

      return [isProblem ? candidate({
        providerId: "fake/hallstahammar",
        name: "Frank's Gatukök",
        displayName: "Frank's Gatukök, Hallstahammar, Sweden",
        address: {
          road: "Stora Torget",
          houseNumber: "4",
          postalCode: "734 30",
          locality: "Hallstahammar",
          municipality: "Hallstahammar",
          county: "Västmanland",
          countryCode: "se"
        }
      }) : candidate()];
    }
  };
}

function candidate(overrides = {}) {
  return {
    provider: "fake",
    providerId: "fake/frank",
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
    rawImportance: 0.8,
    raw: {},
    ...overrides
  };
}
