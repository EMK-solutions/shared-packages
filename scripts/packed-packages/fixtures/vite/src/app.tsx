import type { SidebarPreferences } from "@emk/app-nav";
import { Panel } from "./panel";
import { SignIn } from "./sign-in";

export function App({ preferences }: { preferences: SidebarPreferences }): React.JSX.Element {
  return (
    <Panel preferences={preferences} activePath="/">
      <SignIn />
    </Panel>
  );
}
