import { renderToString } from "react-dom/server";
import { SignIn } from "./sign-in";

console.log(renderToString(<SignIn />));
