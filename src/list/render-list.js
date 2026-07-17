import { removeChildren } from "../shared/dom.js";

export function renderList(element, places, selectedPlaceId, onSelectPlace) {
  removeChildren(element);

  for (const place of places) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const name = document.createElement("strong");
    const meta = document.createElement("span");

    button.className = "place-card";
    button.type = "button";
    button.setAttribute("aria-current", String(place.id === selectedPlaceId));
    button.addEventListener("click", () => onSelectPlace(place.id));

    name.textContent = place.officialName;
    meta.textContent = [place.cityOrMunicipality, place.address, confidenceLabel(place.researchConfidence)].filter(Boolean).join(" · ");

    button.append(name, meta);
    item.append(button);
    element.append(item);
  }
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
