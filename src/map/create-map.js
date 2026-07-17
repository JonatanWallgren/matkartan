import { initialView, tileProvider } from "../config/map.js";

export function createMap(element) {
  const map = L.map(element).setView(initialView.center, initialView.zoom);

  L.tileLayer(tileProvider.urlTemplate, {
    attribution: tileProvider.attribution,
    maxZoom: tileProvider.maxZoom
  }).addTo(map);

  return map;
}
