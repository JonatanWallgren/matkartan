import test from "node:test";
import assert from "node:assert/strict";
import { markerClassForConfidence } from "../src/map/render-markers.js";

test("maps confidence values to marker classes", () => {
  assert.equal(markerClassForConfidence("HIGH"), "map-marker--high");
  assert.equal(markerClassForConfidence("MEDIUM"), "map-marker--medium");
  assert.equal(markerClassForConfidence("LOW"), "map-marker--low");
  assert.equal(markerClassForConfidence(undefined), "map-marker--unknown");
});
