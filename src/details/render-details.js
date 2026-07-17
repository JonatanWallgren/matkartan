import { removeChildren } from "../shared/dom.js";

export function renderDetails(element, place) {
  removeChildren(element);

  if (!place) {
    const heading = document.createElement("h2");
    const body = document.createElement("p");
    heading.textContent = "Välj en plats";
    body.textContent = "Klicka på en markör eller en plats i listan.";
    element.append(heading, body);
    return;
  }

  const heading = document.createElement("h2");
  const facts = document.createElement("dl");

  heading.textContent = place.officialName;

  appendFact(facts, "Stad", place.cityOrMunicipality);
  appendFact(facts, "Adress", place.address);
  appendFact(facts, "Säkerhet", confidenceLabel(place.researchConfidence));
  if (place.researchConfidence === "LOW") {
    appendFact(facts, "Kommentar", "Ungefärlig plats - kontrollera adressen innan du reser.");
  }
  if (place.coordinateSource) {
    appendFact(facts, "Koordinatkälla", place.coordinateSource);
  }

  element.append(heading, facts);

  if (place.notes) {
    const notes = document.createElement("p");
    notes.textContent = place.notes;
    element.append(notes);
  }

  const sourceList = renderSources(place.sources);
  if (sourceList) {
    element.append(sourceList);
  }
}

function appendFact(list, label, value) {
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  list.append(term, description);
}

function renderSources(sources) {
  const validSources = (sources ?? []).map(toSafeSource).filter(Boolean);
  if (validSources.length === 0) {
    return null;
  }

  const section = document.createElement("section");
  const heading = document.createElement("h3");
  const list = document.createElement("ul");
  section.className = "source-list";
  heading.textContent = "Källor";

  for (const [index, source] of validSources.entries()) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = source.url.href;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.textContent = sourceLabel(source.type, index);
    item.append(link);
    list.append(item);
  }

  section.append(heading, list);
  return section;
}

function toSafeSource(source) {
  try {
    const url = new URL(source.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    return {
      type: source.type,
      url
    };
  } catch {
    return null;
  }
}

function sourceLabel(type, index) {
  if (type === "official") {
    return "Officiell webbplats";
  }
  if (type === "tourism") {
    return "Turismlänk";
  }
  if (type === "map") {
    return "Kartkälla";
  }
  return `Källa ${index + 1}`;
}

function confidenceLabel(confidence) {
  if (confidence === "HIGH") {
    return "Hög säkerhet";
  }
  if (confidence === "MEDIUM") {
    return "Medelhög säkerhet";
  }
  if (confidence === "LOW") {
    return "Ungefärlig plats";
  }
  return "Okänd säkerhet";
}
