import type {
  AppPanelDestination,
  AppPanelProfile,
  AppPanelSection,
} from "./app-panel-types";

export function sectionDestinations(
  section: AppPanelSection,
): AppPanelDestination[] {
  return section.destinations.flatMap((destination) => [
    destination,
    ...(destination.children?.available ?? []),
  ]);
}

export function profileDestinations(
  profile: AppPanelProfile,
): AppPanelDestination[] {
  return profile.sections.flatMap(sectionDestinations);
}
