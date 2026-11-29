import type { Period, Place, Profile } from "./schemas";

export const DEFAULT_PLACE: Place = {
  id: 1275004,
  name: "Kolkata",
  region: "West Bengal",
  country: "India",
  latitude: 22.56263,
  longitude: 88.36304,
};

export const DEFAULT_PROFILE: Profile = {
  householdSize: 4,
  children: true,
  olderAdults: false,
  commute: "car",
  commuteTime: "09:00",
  activity: "exercise",
  activityTime: "07:00",
  budget: "no-spend",
  exhaustFan: false,
  purifier: false,
};

export const COMMUTES = {
  car: "Car", motorbike: "Motorbike", transit: "Public transport",
  walk: "Walking", cycle: "Cycling", home: "Work from home / no commute",
};
export const ACTIVITIES = {
  exercise: "Outdoor exercise", walking: "Walking", play: "Outdoor play",
  errands: "Errands", none: "No outdoor activity",
};
export const BUDGETS = {
  "no-spend": "No extra spending", low: "Low budget", flexible: "Flexible budget",
};
export const PERIODS: Record<Period, string> = {
  morning: "Morning", afternoon: "Afternoon", evening: "Evening",
};

export const GUIDANCE = {
  airnow: { label: "AirNow (PDF)", url: "https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf" },
  indoor: { label: "EPA indoor air", url: "https://www.epa.gov/indoor-air-quality-iaq/sources-indoor-particulate-matter-pm" },
  cooking: { label: "EPA cooking guidance", url: "https://www.epa.gov/indoor-air-quality-iaq/strategies-improving-indoor-air-quality-while-cooking-infographic" },
  filtration: { label: "EPA air cleaners", url: "https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home" },
  transport: { label: "EPA cleaner transport", url: "https://www.epa.gov/transportation-air-pollution-and-climate-change/what-you-can-do-reduce-pollution-vehicles-and" },
};

export const CAMS_URL = "https://atmosphere.copernicus.eu/";
export const OPEN_METEO_URL = "https://open-meteo.com/en/docs/air-quality-api";
export const STORAGE_KEY = "smogwise.preferences.v1";
