// The one backend the web page uses.
import { WebBackend } from "./backend";
import { indexedDbBooks } from "./bookStore";

export const web = new WebBackend(localStorage, indexedDbBooks);
