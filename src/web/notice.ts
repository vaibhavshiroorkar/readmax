// The notice that points web readers to the full app. Dismissing it is
// remembered in this browser.
export const RELEASES_URL =
  "https://github.com/vaibhavshiroorkar/readmax/releases/latest";

const DISMISSED_KEY = "readmax.web.noticeDismissed";

export function noticeDismissed(kv: Pick<Storage, "getItem">): boolean {
  return kv.getItem(DISMISSED_KEY) === "1";
}

export function dismissNotice(kv: Pick<Storage, "setItem">): void {
  kv.setItem(DISMISSED_KEY, "1");
}
