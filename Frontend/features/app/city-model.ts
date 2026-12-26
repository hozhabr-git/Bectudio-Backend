import { ROUTES } from "@/lib/routes";

// The brand-as-city model districts: a single source of truth shared by the
// city grid, the per-district pages, the admin upload board and the backend.
// `key` is the stable identifier stored in the DB; `slug` is the URL segment.
export type CityModelDistrict = {
  key: string;
  slug: string;
  name: string;
  description: string;
};

export const CITY_MODEL_DISTRICTS: readonly CityModelDistrict[] = [
  {
    key: "CITY_SLOGAN",
    slug: "city-slogan",
    name: "City Slogan",
    description: "The short, memorable line that captures the city's promise.",
  },
  {
    key: "SHARED_EXPERIENCE",
    slug: "shared-experience",
    name: "Shared Experience",
    description: "The moments people collectively live through in the city.",
  },
  {
    key: "RELEVANT_TOUCHPOINTS",
    slug: "relevant-touchpoints",
    name: "Relevant Touchpoints",
    description: "The places, channels, and encounters where people meet the city.",
  },
  {
    key: "STRATEGIC_RESOURCES",
    slug: "strategic-resources",
    name: "Strategic Resources",
    description: "The resources and assets the city can build from.",
  },
  {
    key: "REVENUE_MODEL",
    slug: "revenue-model",
    name: "Revenue Model",
    description: "How the city sustains and grows its economic engine.",
  },
  {
    key: "CITIZEN_PERSONA",
    slug: "citizen-persona",
    name: "Citizen Persona",
    description: "The citizen profile that represents who the city is designed for.",
  },
  {
    key: "PERSONAL_HABITS",
    slug: "personal-habits",
    name: "Personal Habits",
    description: "The routines and individual behaviours that shape city life.",
  },
  {
    key: "COMMUNICATIONS",
    slug: "communications",
    name: "Communications",
    description: "How the city speaks, signals, and keeps people connected.",
  },
  {
    key: "ATTRACTION_TO_THE_CITY",
    slug: "attraction-to-the-city",
    name: "Attraction to the City",
    description: "What draws people toward the city and invites participation.",
  },
  {
    key: "EXIT_FROM_THE_CITY",
    slug: "exit-from-the-city",
    name: "Exit from the City",
    description: "How people leave, return, remember, or move on from the city.",
  },
  {
    key: "PURPOSE",
    slug: "purpose",
    name: "Purpose",
    description: "The reason the city exists and the meaning it creates.",
  },
  {
    key: "FRAMEWORK",
    slug: "framework",
    name: "Framework",
    description: "The cultural and strategic frame that organizes the city.",
  },
  {
    key: "SUCCESS_DEFINITION",
    slug: "success-definition",
    name: "Success Definition",
    description: "The criteria that define whether the city is succeeding.",
  },
  {
    key: "ENEMIES_BARRIERS",
    slug: "enemies-and-barriers",
    name: "Enemies & Barriers",
    description: "The opposing forces, frictions, and obstacles the city must overcome.",
  },
  {
    key: "CITY_HEROES",
    slug: "city-heroes",
    name: "City Heroes",
    description: "The supporting roles and champions that complete the city.",
  },
] as const;

export function cityModelDistrictPath(slug: string): string {
  return `${ROUTES.brainRoadmapCityModel}/${slug}`;
}

export function getCityModelDistrictBySlug(
  slug: string,
): CityModelDistrict | null {
  return CITY_MODEL_DISTRICTS.find((district) => district.slug === slug) ?? null;
}

export function getCityModelDistrictByKey(
  key: string,
): CityModelDistrict | null {
  return CITY_MODEL_DISTRICTS.find((district) => district.key === key) ?? null;
}

export function isCityModelDistrictKey(key: string): boolean {
  return CITY_MODEL_DISTRICTS.some((district) => district.key === key);
}
