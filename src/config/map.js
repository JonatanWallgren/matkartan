// Local development only. The public OpenStreetMap tile server is not intended
// for production traffic. Replace this module with a production tile provider.
export const tileProvider = {
  urlTemplate: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19
};

export const initialView = {
  center: [62.2, 15.1],
  zoom: 5
};
