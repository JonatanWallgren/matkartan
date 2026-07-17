import { loadPlaces } from "./data/load-places.js";
import { createStore } from "./state/store.js";
import { createMap } from "./map/create-map.js";
import { createMarkerRenderer } from "./map/render-markers.js";
import { selectPlace } from "./map/map-selection.js";
import { renderList } from "./list/render-list.js";
import { renderDetails } from "./details/render-details.js";
import { filterPlaces } from "./search/filter-places.js";
import { getRequiredElement } from "./shared/dom.js";

const store = createStore();

const mapElement = getRequiredElement("#map");
const listElement = getRequiredElement("#place-list");
const detailsElement = getRequiredElement("#details");
const searchElement = getRequiredElement("#place-search");
const countElement = getRequiredElement("#result-count");

const markerRenderer = createSafeMarkerRenderer(mapElement);

searchElement.addEventListener("input", (event) => {
  store.setState({
    query: event.target.value,
    selectedPlaceId: null
  });
});

store.subscribe(render);

loadPlaces()
  .then((places) => {
    store.setState({
      places,
      selectedPlaceId: places[0]?.id ?? null
    });
  })
  .catch((error) => {
    detailsElement.textContent = error.message;
  });

function render(state) {
  const visiblePlaces = filterPlaces(state.places, state);
  const selectedPlace = state.places.find((place) => place.id === state.selectedPlaceId) ?? null;

  markerRenderer.render(visiblePlaces, state.selectedPlaceId);
  renderList(listElement, visiblePlaces, state.selectedPlaceId, (placeId) => {
    selectPlace(store, placeId);
    markerRenderer.focus(placeId);
  });
  renderDetails(detailsElement, selectedPlace);
  countElement.textContent = `${visiblePlaces.length} visas`;
}

function createSafeMarkerRenderer(mapElement) {
  try {
    const map = createMap(mapElement);
    return createMarkerRenderer(map, (placeId) => selectPlace(store, placeId));
  } catch (error) {
    console.warn("Map initialization failed.", error);
    mapElement.textContent = "Kartan kunde inte laddas, men listan är fortfarande tillgänglig.";
    return {
      render() {},
      focus() {}
    };
  }
}
