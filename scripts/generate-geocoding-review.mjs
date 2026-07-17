import fs from "node:fs/promises";
import path from "node:path";

const sourcePath = path.resolve("data/source/restaurants.researched.json");
const resultsPath = path.resolve("data/working/geocoding-results.json");
const decisionsPath = path.resolve("data/working/geocoding-decisions.json");
const outputPath = path.resolve("data/working/geocoding-review.html");

export async function generateGeocodingReview(options = {}) {
  const source = JSON.parse(await fs.readFile(options.sourcePath ?? sourcePath, "utf8"));
  const results = await readJsonIfExists(options.resultsPath ?? resultsPath, { records: [] });
  const decisions = await readJsonIfExists(options.decisionsPath ?? decisionsPath, {
    schemaVersion: 1,
    decisions: {}
  });

  const recordsById = new Map(source.places.map((record) => [record.id, record]));
  const reviewRecords = results.records.map((resultRecord) => ({
    source: recordsById.get(resultRecord.recordId),
    result: resultRecord,
    decision: decisions.decisions[resultRecord.recordId] ?? null
  })).filter((entry) => entry.source);

  const html = renderHtml(reviewRecords, decisions);
  await fs.mkdir(path.dirname(options.outputPath ?? outputPath), { recursive: true });
  await fs.writeFile(options.outputPath ?? outputPath, html);
  return { count: reviewRecords.length, outputPath: options.outputPath ?? outputPath };
}

function renderHtml(reviewRecords, decisions) {
  const payload = JSON.stringify({ reviewRecords, decisions }, null, 2).replaceAll("</", "<\\/");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Matkartan geocoding review</title>
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
    <style>
      :root { font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #20201d; background: #f8f7f4; }
      body { margin: 0; }
      header, main { padding: 1rem; }
      header { display: flex; gap: 1rem; align-items: end; justify-content: space-between; background: #fff; border-bottom: 1px solid #d9d5cc; }
      h1, h2, h3, p { margin: 0; }
      button, select, label { font: inherit; }
      .toolbar { display: flex; gap: .5rem; flex-wrap: wrap; align-items: center; }
      .layout { display: grid; grid-template-columns: 18rem minmax(0, 1fr); gap: 1rem; }
      .queue { display: grid; gap: .4rem; align-content: start; max-height: calc(100vh - 7rem); overflow: auto; }
      .queue button, .actions button { border: 1px solid #c8c3b8; border-radius: 6px; background: #fff; padding: .55rem .65rem; text-align: left; cursor: pointer; }
      .queue button[aria-current="true"] { border-color: #1d6b5f; box-shadow: inset 3px 0 0 #1d6b5f; }
      .review { display: grid; gap: 1rem; }
      .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
      .panel { background: #fff; border: 1px solid #d9d5cc; border-radius: 8px; padding: 1rem; }
      dl { display: grid; grid-template-columns: max-content 1fr; gap: .45rem .75rem; margin: .75rem 0 0; }
      dt { font-weight: 700; color: #68645d; }
      dd { margin: 0; }
      .mismatch, .warning { border-left: 4px solid #b14d37; padding-left: .6rem; }
      .reason { border-left: 4px solid #1d6b5f; padding-left: .6rem; }
      .badge { display: inline-block; border: 1px solid #c8c3b8; border-radius: 999px; padding: .15rem .5rem; font-size: .85rem; }
      .HIGH { background: #e5f2ed; }
      .MEDIUM { background: #fff2c4; }
      .LOW { background: #f8ddd8; }
      #map { min-height: 20rem; border: 1px solid #d9d5cc; border-radius: 8px; overflow: hidden; }
      textarea { width: 100%; min-height: 12rem; font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
      @media (max-width: 850px) { .layout, .grid { grid-template-columns: 1fr; } .queue { max-height: none; } }
    </style>
  </head>
  <body>
    <header>
      <div>
        <h1>Geocoding Review</h1>
        <p>Candidates are evidence. Accepted coordinates come from review decisions.</p>
      </div>
      <div class="toolbar">
        <label><input id="unresolved" type="checkbox"> unresolved only</label>
        <select id="confidence">
          <option value="">All confidence</option>
          <option>HIGH</option>
          <option>MEDIUM</option>
          <option>LOW</option>
        </select>
      </div>
    </header>
    <main class="layout">
      <nav class="queue" id="queue"></nav>
      <section class="review">
        <div class="actions">
          <button id="previous" type="button">Previous</button>
          <button id="next" type="button">Next</button>
          <button id="accept" type="button">Accept candidate</button>
          <button id="reject" type="button">Reject</button>
          <button id="defer" type="button">Defer</button>
        </div>
        <div id="content"></div>
        <div id="map"></div>
        <section class="panel">
          <h2>Decisions JSON</h2>
          <p>Download or copy this JSON into data/working/geocoding-decisions.json.</p>
          <div class="actions">
            <button id="copy" type="button">Copy JSON</button>
            <button id="download" type="button">Download JSON</button>
          </div>
          <textarea id="decisions-json" spellcheck="false"></textarea>
        </section>
      </section>
    </main>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script>
      const initialData = ${payload};
      let index = 0;
      const decisions = structuredClone(initialData.decisions);
      const queue = document.querySelector("#queue");
      const content = document.querySelector("#content");
      const output = document.querySelector("#decisions-json");
      const confidence = document.querySelector("#confidence");
      const unresolved = document.querySelector("#unresolved");
      const map = L.map("map").setView([62.2, 15.1], 5);
      let markerLayer = L.layerGroup().addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(map);

      function visibleRecords() {
        return initialData.reviewRecords.filter((entry) => {
          const top = entry.result.candidates[0]?.evaluation?.confidence ?? "";
          const hasDecision = Boolean(decisions.decisions[entry.result.recordId]);
          return (!confidence.value || top === confidence.value) && (!unresolved.checked || !hasDecision);
        });
      }

      function render() {
        const records = visibleRecords();
        if (index >= records.length) index = Math.max(0, records.length - 1);
        queue.replaceChildren(...records.map((entry, i) => {
          const button = document.createElement("button");
          button.type = "button";
          button.setAttribute("aria-current", String(i === index));
          button.textContent = entry.source.business.officialName || entry.result.recordId;
          button.onclick = () => { index = i; render(); };
          return button;
        }));

        const entry = records[index];
        if (!entry) {
          content.innerHTML = '<section class="panel"><h2>No records match the current filters.</h2></section>';
          markerLayer.clearLayers();
          renderDecisionJson();
          return;
        }

        const candidateEntry = entry.result.candidates[0];
        const candidate = candidateEntry?.candidate;
        const evaluation = candidateEntry?.evaluation;
        content.innerHTML = renderEntry(entry, candidate, evaluation);
        markerLayer.clearLayers();
        if (candidate) {
          const marker = L.marker([candidate.latitude, candidate.longitude]).bindPopup(candidate.displayName || candidate.providerId);
          markerLayer.addLayer(marker);
          map.setView([candidate.latitude, candidate.longitude], 15);
        }
        renderDecisionJson();
      }

      function renderEntry(entry, candidate, evaluation) {
        const source = entry.source;
        const address = source.addressCandidates[entry.result.addressCandidateIndex]?.formatted || "";
        const decision = decisions.decisions[entry.result.recordId]?.decision || "UNRESOLVED";
        return '<div class="grid">' +
          panel('Expected', facts([
            ['Official name', source.business.officialName],
            ['Extracted name', source.source.extractedName],
            ['Business status', source.business.status],
            ['Submitted address', address],
            ['Expected city', source.cityOrMunicipality],
            ['Notes', source.business.notes]
          ])) +
          panel('Candidate', candidate ? facts([
            ['Returned name', candidate.name],
            ['Returned address', candidate.displayName],
            ['Coordinates', candidate.latitude + ', ' + candidate.longitude],
            ['Result type', candidate.matchType],
            ['Provider ID', candidate.providerId],
            ['Query', entry.result.query]
          ]) : '<p>No candidate.</p>') +
          panel('Evaluation', evaluation ? '<p><span class="badge ' + evaluation.confidence + '">' + evaluation.confidence + '</span> Score ' + evaluation.score + ' Decision ' + decision + '</p>' +
            '<h3>Reasons</h3>' + list(evaluation.reasons, 'reason') +
            '<h3>Warnings</h3>' + list(evaluation.warnings, 'warning') : '<p>No evaluation.</p>') +
          panel('Review state', facts([
            ['Record status', entry.result.status],
            ['Checked at', entry.result.checkedAt],
            ['Stored decision', decision]
          ])) +
        '</div>';
      }

      function panel(title, body) { return '<section class="panel"><h2>' + escapeHtml(title) + '</h2>' + body + '</section>'; }
      function facts(rows) { return '<dl>' + rows.map(([k, v]) => '<dt>' + escapeHtml(k) + '</dt><dd>' + escapeHtml(v ?? '') + '</dd>').join('') + '</dl>'; }
      function list(items, cls) { return '<ul>' + (items || []).map((item) => '<li class="' + cls + '">' + escapeHtml(item) + '</li>').join('') + '</ul>'; }
      function escapeHtml(value) { return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;'); }
      function currentEntry() { return visibleRecords()[index]; }
      function decide(decision) {
        const entry = currentEntry();
        if (!entry) return;
        decisions.decisions[entry.result.recordId] = {
          decision,
          candidateIndex: decision === 'ACCEPTED' ? 0 : null,
          reviewedAt: new Date().toISOString().slice(0, 10),
          reviewer: null,
          notes: decision === 'ACCEPTED' ? 'Accepted through static geocoding review.' : ''
        };
        render();
      }
      function renderDecisionJson() { output.value = JSON.stringify(decisions, null, 2) + '\\n'; }
      document.querySelector("#previous").onclick = () => { index = Math.max(0, index - 1); render(); };
      document.querySelector("#next").onclick = () => { index = Math.min(visibleRecords().length - 1, index + 1); render(); };
      document.querySelector("#accept").onclick = () => decide('ACCEPTED');
      document.querySelector("#reject").onclick = () => decide('REJECTED');
      document.querySelector("#defer").onclick = () => decide('DEFERRED');
      document.querySelector("#copy").onclick = () => navigator.clipboard.writeText(output.value);
      document.querySelector("#download").onclick = () => {
        const url = URL.createObjectURL(new Blob([output.value], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'geocoding-decisions.json';
        a.click();
        URL.revokeObjectURL(url);
      };
      confidence.onchange = render;
      unresolved.onchange = render;
      render();
    </script>
  </body>
</html>
`;
}

async function readJsonIfExists(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateGeocodingReview()
    .then((result) => console.log(`Wrote ${result.count} review records to ${result.outputPath}.`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
