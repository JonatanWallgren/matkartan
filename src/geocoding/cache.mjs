import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export class GeocodingCache {
  constructor(cacheDir = "data/working/geocoding-cache") {
    this.cacheDir = cacheDir;
  }

  key(provider, query, options = {}) {
    const stableOptions = Object.fromEntries(Object.entries(options).sort(([a], [b]) => a.localeCompare(b)));
    const payload = JSON.stringify({
      provider,
      query: query.toLocaleLowerCase("sv-SE"),
      options: stableOptions
    });
    return crypto.createHash("sha256").update(payload).digest("hex");
  }

  filePath(key) {
    return path.join(this.cacheDir, `${key}.json`);
  }

  async read(key) {
    try {
      return JSON.parse(await fs.readFile(this.filePath(key), "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async write(key, payload) {
    await fs.mkdir(this.cacheDir, { recursive: true });
    const finalPath = this.filePath(key);
    const tempPath = `${finalPath}.${process.pid}.tmp`;
    await fs.writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`);
    await fs.rename(tempPath, finalPath);
  }
}
