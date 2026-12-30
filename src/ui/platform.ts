import { platform } from "../platform/abilities";

/** The Android app, not a browser on an Android phone. */
export const isAndroid = platform === "android";
