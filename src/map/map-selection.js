export function selectPlace(store, placeId) {
  store.setState({ selectedPlaceId: placeId });
}
