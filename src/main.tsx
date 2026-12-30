import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { setEinkScreen } from "./reader/engine/eink";
import { loadSettings } from "./reader/settings/settings";
import { initLook } from "./ui/look";
import { addGroupBy } from "./util/groupBy";

addGroupBy(Object, Map);

// Before the first paint, so an e-ink screen never shows the opening motion.
setEinkScreen(loadSettings().eink);
initLook();

// In a browser, src/web opens the library before the same App. __WEB__ is a
// build constant, so the apps carry none of it.
const Root = lazy(() => (__WEB__ ? import("./web/WebShell") : import("./App")));

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </React.StrictMode>,
);
