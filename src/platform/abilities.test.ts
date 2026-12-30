import { expect, it } from "vitest";
import { abilitiesOf, platformOf } from "./abilities";

const PHONE_BROWSER =
  "Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/145.0.0.0 Mobile Safari/537.36";
const PC =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/145.0.0.0 Safari/537.36";

it("calls a browser on an Android phone web, not Android", () => {
  expect(platformOf(true, PHONE_BROWSER)).toBe("web");
  expect(platformOf(true, PC)).toBe("web");
});

it("tells the two apps apart by the browser's name", () => {
  expect(platformOf(false, PHONE_BROWSER)).toBe("android");
  expect(platformOf(false, PC)).toBe("windows");
});

it("gives a browser none of the abilities that need the app", () => {
  expect(Object.values(abilitiesOf("web"))).not.toContain(true);
});

it("keeps what each app can do today", () => {
  const { volumeKeys, closeToTray, ...both } = abilitiesOf("windows");
  expect([volumeKeys, closeToTray]).toEqual([false, true]);
  expect(Object.values(both)).not.toContain(false);
  expect(abilitiesOf("android")).toEqual({
    ...both,
    volumeKeys: true,
    closeToTray: false,
  });
});
