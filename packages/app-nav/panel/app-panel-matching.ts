export type DestinationMatch = "exact" | "prefix";

export interface ProfilePathRule<ProfileId extends string = string> {
  profileId: ProfileId;
  pathPrefix: string;
}

export interface DestinationPathRule<DestinationId extends string = string> {
  destinationId: DestinationId;
  href: string;
  match?: DestinationMatch;
}

function normalizePath(pathname: string): string {
  if (pathname === "/") {
    return pathname;
  }
  return pathname.replace(/\/+$/, "");
}

function isAtOrBelow(pathname: string, href: string): boolean {
  const path = normalizePath(pathname);
  const target = normalizePath(href);
  return path === target || (target === "/" ? path.startsWith("/") : path.startsWith(`${target}/`));
}

export function resolveProfileId<ProfileId extends string>(
  pathname: string,
  rules: readonly ProfilePathRule<ProfileId>[],
  defaultProfileId: ProfileId,
): ProfileId {
  const match = [...rules]
    .filter((rule) => isAtOrBelow(pathname, rule.pathPrefix))
    .sort((left, right) => normalizePath(right.pathPrefix).length - normalizePath(left.pathPrefix).length)[0];
  return match?.profileId ?? defaultProfileId;
}

export function findActiveDestinationId<DestinationId extends string>(
  pathname: string,
  destinations: readonly DestinationPathRule<DestinationId>[],
): DestinationId | undefined {
  const matches = destinations.filter((destination) => {
    const match = destination.match ?? "prefix";
    return match === "exact"
      ? normalizePath(pathname) === normalizePath(destination.href)
      : isAtOrBelow(pathname, destination.href);
  });
  matches.sort((left, right) => normalizePath(right.href).length - normalizePath(left.href).length);
  return matches[0]?.destinationId;
}
