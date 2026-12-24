import { readSidebarPreferences } from "@emk/app-nav";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./styles.css";

createRoot(document.getElementById("root")!).render(<App preferences={readSidebarPreferences(document.cookie, "packed")} />);
