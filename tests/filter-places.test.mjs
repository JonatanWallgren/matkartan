import test from "node:test";
import assert from "node:assert/strict";
import { filterPlaces } from "../src/search/filter-places.js";

const places = [
  {
    id: "beirut-cafe",
    officialName: "Beirut Café",
    researchConfidence: "HIGH",
    cityOrMunicipality: "Stockholm",
    address: "Nybrogatan 29",
    searchText: "beirut café stockholm nybrogatan 29 high"
  },
  {
    id: "albertina",
    officialName: "Restaurang Albertina",
    researchConfidence: "LOW",
    cityOrMunicipality: "Söderhamn",
    address: "Skärså 448",
    searchText: "restaurang albertina söderhamn skärså 448 low"
  },
  {
    id: "medium",
    officialName: "Medium Place",
    researchConfidence: "MEDIUM",
    cityOrMunicipality: "Lund",
    address: "Testgatan 1",
    searchText: "medium place lund testgatan 1 medium"
  }
];

test("returns all places by default", () => {
  assert.deepEqual(filterPlaces(places).map((place) => place.id), ["beirut-cafe", "albertina", "medium"]);
});

test("matches name, city, and address text", () => {
  assert.deepEqual(filterPlaces(places, { query: "söder" }).map((place) => place.id), ["albertina"]);
  assert.deepEqual(filterPlaces(places, { query: "nybro" }).map((place) => place.id), ["beirut-cafe"]);
});

test("filters by confidence when provided", () => {
  const result = filterPlaces(places, {
    query: "lund",
    confidences: new Set(["MEDIUM"])
  });

  assert.deepEqual(result.map((place) => place.id), ["medium"]);
});
