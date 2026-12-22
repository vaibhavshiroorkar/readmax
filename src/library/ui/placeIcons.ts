// The icons a place can have in the side menu. The name is saved with the
// place and synced, so a name never changes meaning; one from a newer
// Readmax shows as the default here.
import type { IconName } from "../../ui/Icon";
import type { Place } from "../places";

const DEFAULT: IconName = "books";

export const PLACE_ICONS: { name: IconName; label: string }[] = [
  { name: DEFAULT, label: "Books" },
  { name: "shelf", label: "Shelf" },
  { name: "star", label: "Star" },
  { name: "heart", label: "Heart" },
  { name: "bookmark", label: "Bookmark" },
  { name: "flag", label: "Flag" },
  { name: "moon", label: "Moon" },
  { name: "leaf", label: "Leaf" },
  { name: "bulb", label: "Light bulb" },
  { name: "cap", label: "Study" },
  { name: "case", label: "Work" },
  { name: "code", label: "Code" },
  { name: "music", label: "Music" },
  { name: "globe", label: "World" },
  { name: "person", label: "Person" },
];

export const placeIcon = (place: Place): IconName =>
  PLACE_ICONS.find((i) => i.name === place.icon)?.name ?? DEFAULT;
