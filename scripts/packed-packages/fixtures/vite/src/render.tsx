import { readSidebarPreferences } from "@emk/app-nav";
import { renderToString } from "react-dom/server";
import { App } from "./app";

console.log(renderToString(<App preferences={readSidebarPreferences("packed_sidebar_layout=icon", "packed")} />));
