export function filterPlaces(places, { query = "", confidences = new Set() } = {}) {
  const normalizedQuery = normalize(query);

  return places.filter((place) => {
    if (confidences.size > 0 && !confidences.has(place.researchConfidence)) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return normalize(place.searchText).includes(normalizedQuery);
  });
}

function normalize(value) {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase("sv-SE");
}
