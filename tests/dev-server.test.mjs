import test from "node:test";
import assert from "node:assert/strict";
import { createRequestHandler, safeJoin } from "../scripts/dev-server.mjs";

test("serves root, review page, JSON, JavaScript, and CSS with expected content types", async () => {
  const handler = createRequestHandler(process.cwd());

  const root = await request(handler, "/");
  assert.equal(root.status, 200);
  assert.match(root.contentType, /^text\/html/);
  assert.match(root.body, /<title>Matkartan<\/title>/);

  const review = await request(handler, "/data/working/geocoding-review.html");
  assert.equal(review.status, 200);
  assert.match(review.contentType, /^text\/html/);
  assert.match(review.body, /Geocoding Review/);

  const json = await request(handler, "/data/public/places.json");
  assert.equal(json.status, 200);
  assert.match(json.contentType, /^application\/json/);

  const js = await request(handler, "/src/main.js");
  assert.equal(js.status, 200);
  assert.match(js.contentType, /^text\/javascript/);

  const css = await request(handler, "/styles/base.css");
  assert.equal(css.status, 200);
  assert.match(css.contentType, /^text\/css/);
});

test("returns 404 for missing files and rejects directory traversal", async () => {
  const handler = createRequestHandler(process.cwd());
  const missing = await request(handler, "/missing-file.txt");
  assert.equal(missing.status, 404);

  assert.throws(() => safeJoin(process.cwd(), "/../package.json"), /Invalid path/);

  const traversal = await request(handler, "/%2e%2e/package.json");
  assert.equal(traversal.status, 404);
});

async function request(handler, url) {
  const chunks = [];
  const response = {
    status: null,
    headers: {},
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
    },
    end(body) {
      if (body) {
        chunks.push(Buffer.isBuffer(body) ? body : Buffer.from(String(body)));
      }
    }
  };

  await handler({ url, headers: { host: "localhost:3000" } }, response);

  return {
    status: response.status,
    contentType: response.headers["content-type"] ?? "",
    body: Buffer.concat(chunks).toString("utf8")
  };
}
