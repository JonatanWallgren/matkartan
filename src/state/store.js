export function createStore(initialState) {
  const listeners = new Set();
  const state = {
    places: [],
    query: "",
    confidences: new Set(),
    selectedPlaceId: null,
    ...initialState
  };

  return {
    getState() {
      return state;
    },
    setState(patch) {
      Object.assign(state, patch);
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
