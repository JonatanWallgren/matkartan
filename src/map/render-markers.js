export function createMarkerRenderer(map, onSelectPlace) {
  const clusterLayer = L.markerClusterGroup({
    disableClusteringAtZoom: 16
  });
  const markersById = new Map();
  map.addLayer(clusterLayer);
  let hasFitInitialBounds = false;

  return {
    render(places, selectedPlaceId) {
      clusterLayer.clearLayers();

      const markers = places.map((place) => getOrCreateMarker(place, markersById, onSelectPlace));

      clusterLayer.addLayers(markers);

      if (!hasFitInitialBounds && markers.length > 0) {
        const bounds = L.featureGroup(markers).getBounds();
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
        hasFitInitialBounds = true;
      }

      updateSelectedMarkerClasses(markersById, selectedPlaceId);
      const selectedMarker = markersById.get(selectedPlaceId);
      if (selectedMarker) {
        clusterLayer.zoomToShowLayer(selectedMarker, () => selectedMarker.openPopup());
      }
    },
    focus(placeId) {
      const marker = markersById.get(placeId);
      if (!marker) {
        return;
      }
      clusterLayer.zoomToShowLayer(marker, () => marker.openPopup());
    }
  };
}

function getOrCreateMarker(place, markersById, onSelectPlace) {
  const existing = markersById.get(place.id);
  if (existing) {
    existing.options.place = place;
    existing.setIcon(createMarkerIcon(place, existing.options.selected));
    existing.setPopupContent(renderPopup(place));
    return existing;
  }

  const marker = L.marker([place.latitude, place.longitude], {
    icon: createMarkerIcon(place, false),
    title: markerTitle(place),
    alt: markerTitle(place),
    placeId: place.id,
    place,
    selected: false
  });
  marker.bindPopup(renderPopup(place));
  marker.on("click", () => onSelectPlace(place.id));
  markersById.set(place.id, marker);
  return marker;
}

function updateSelectedMarkerClasses(markersById, selectedPlaceId) {
  for (const marker of markersById.values()) {
    const selected = marker.options.placeId === selectedPlaceId;
    if (marker.options.selected !== selected) {
      marker.options.selected = selected;
      marker.setIcon(createMarkerIcon(marker.options.place, selected));
    }
  }
}

function createMarkerIcon(place, selected) {
  const className = [
    "map-marker",
    markerClassForConfidence(place.researchConfidence),
    selected ? "map-marker--selected" : ""
  ].filter(Boolean).join(" ");

  return L.divIcon({
    className,
    html: `<span class="map-marker__dot" aria-hidden="true"></span><span class="sr-only">${escapeHtml(markerTitle(place))}</span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12]
  });
}

export function markerClassForConfidence(confidence) {
  switch (confidence) {
    case "HIGH":
      return "map-marker--high";
    case "MEDIUM":
      return "map-marker--medium";
    case "LOW":
      return "map-marker--low";
    default:
      return "map-marker--unknown";
  }
}

function renderPopup(place) {
  return `
    <div class="place-popup">
      <strong>${escapeHtml(place.officialName)}</strong>
      <span>${escapeHtml(place.address)}</span>
      <span>${escapeHtml(confidenceLabel(place.researchConfidence))}</span>
    </div>
  `;
}

function markerTitle(place) {
  return `${place.officialName}, ${place.cityOrMunicipality || "okänd ort"}, ${confidenceLabel(place.researchConfidence).toLocaleLowerCase("sv-SE")}`;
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

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
