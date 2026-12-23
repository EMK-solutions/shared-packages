import { returnAddress } from "@emk/auth/core/auth-urls";
import { Button } from "@emk/ui-kit/ui/button";
import { SignIn } from "./sign-in";
import { SITE_CONFIG } from "./site-config";

/** A server component: the logic and the button work without "use client", the form brings its own. */
export default function Page(): React.JSX.Element {
  return (
    <main>
      <SignIn />
      <Button variant="outline">Button of ui-kit</Button>
      <p>Return address: {returnAddress("/en/items", SITE_CONFIG)}</p>
    </main>
  );
}
