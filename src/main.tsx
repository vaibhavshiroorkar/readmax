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

// The web build (src/web) is the reader alone; __WEB__ is a build constant,
// so each build carries only its own root.
const Root = lazy(() => (__WEB__ ? import("./web/WebApp") : import("./App")));

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </React.StrictMode>,
);
