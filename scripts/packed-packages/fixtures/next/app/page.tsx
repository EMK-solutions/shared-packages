import { readSidebarPreferences } from "@emk/app-nav";
import { returnAddress } from "@emk/auth/core/auth-urls";
import { Button } from "@emk/ui-kit/ui/button";
import { headers } from "next/headers";
import { AppFrame } from "./app-frame";
import { SignIn } from "./sign-in";
import { SITE_CONFIG } from "./site-config";
import { Usage } from "./usage";

/**
 * A server component: the logic, the button and the read of the stored panel layout work without "use client".
 * The form, the panel and the usage bring their own.
 */
export default async function Page(): Promise<React.JSX.Element> {
  const preferences = readSidebarPreferences((await headers()).get("cookie") ?? "", "packed");
  return (
    <AppFrame preferences={preferences}>
      <SignIn />
      <Usage />
      <Button variant="outline">Button of ui-kit</Button>
      <p>Return address: {returnAddress("/en/items", SITE_CONFIG)}</p>
    </AppFrame>
  );
}
