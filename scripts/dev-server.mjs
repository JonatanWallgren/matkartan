import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.cwd();
const port = Number(process.env.PORT ?? 3000);

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"]
]);

export function createRequestHandler(baseDirectory = root) {
  return async function handleRequest(request, response) {
    try {
      const requestedPath = decodeRequestPath(request.url ?? "/");
      const filePath = safeJoin(baseDirectory, requestedPath === "/" ? "/index.html" : requestedPath);
      const stat = await fs.stat(filePath);
      const finalPath = stat.isDirectory() ? path.join(filePath, "index.html") : filePath;
      const body = await fs.readFile(finalPath);

      response.writeHead(200, {
        "content-type": contentTypeForPath(finalPath),
        "cache-control": "no-store"
      });
      response.end(body);
    } catch (error) {
      const status = error.code === "ENOENT" ? 404 : 500;
      response.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
      response.end(status === 404 ? "Not found" : "Server error");
    }
  };
}

export function decodeRequestPath(requestUrl) {
  const rawPath = String(requestUrl).split("?")[0] || "/";
  return decodeURIComponent(rawPath);
}

export function contentTypeForPath(filePath) {
  return contentTypes.get(path.extname(filePath)) ?? "application/octet-stream";
}

export function safeJoin(base, requestedPath) {
  const normalizedBase = path.resolve(base);
  const resolved = path.resolve(base, `.${requestedPath}`);
  const relative = path.relative(normalizedBase, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw Object.assign(new Error("Invalid path"), { code: "ENOENT" });
  }
  return resolved;
}

async function printStartupUrls() {
  const baseUrl = `http://localhost:${port}`;
  const reviewPath = path.join(root, "data/working/geocoding-review.html");
  const reviewExists = await fs.access(reviewPath).then(() => true, () => false);

  console.log("Matkartan development server");
  console.log("");
  console.log("Main app:");
  console.log(`${baseUrl}/`);

  if (reviewExists) {
    console.log("");
    console.log("Geocoding review:");
    console.log(`${baseUrl}/data/working/geocoding-review.html`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = http.createServer(createRequestHandler(root));
  server.listen(port, () => {
    printStartupUrls().catch((error) => {
      console.error(error.message);
    });
  });
}
