import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { setEinkScreen } from "./reader/engine/eink";
import { loadSettings } from "./reader/settings/settings";
import { initLook } from "./ui/look";

// Before the first paint, so an e-ink screen never shows the opening motion.
setEinkScreen(loadSettings().eink);
initLook();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
