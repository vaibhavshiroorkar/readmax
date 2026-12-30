// Which Readmax this is, and what it can do. Screens ask for an ability, not
// for a platform: "not Android" once meant Windows, and now it can also mean
// a browser.
export type Platform = "windows" | "android" | "web";

export interface Abilities {
  /** The library comes from folders on this device. */
  folders: boolean;
  /** My files: the real folders and files behind the library. */
  files: boolean;
  signIn: boolean;
  /** Read a PC's books on the phone over the home network. */
  share: boolean;
  /** Fetch from catalogs, which no browser page may do. */
  catalogs: boolean;
  /** Show websites inside Readmax (the Internet tab). */
  websites: boolean;
  /** Look words up in the dictionary that comes with the apps. */
  words: boolean;
  ownFonts: boolean;
  volumeKeys: boolean;
  closeToTray: boolean;
  /** Readmax installs its own updates. */
  updater: boolean;
}

const BOTH_APPS = {
  folders: true,
  files: true,
  signIn: true,
  share: true,
  catalogs: true,
  websites: true,
  words: true,
  ownFonts: true,
  updater: true,
};

const ABILITIES: Record<Platform, Abilities> = {
  windows: { ...BOTH_APPS, volumeKeys: false, closeToTray: true },
  android: { ...BOTH_APPS, volumeKeys: true, closeToTray: false },
  web: {
    folders: false,
    files: false,
    signIn: false,
    share: false,
    catalogs: false,
    websites: false,
    words: false,
    ownFonts: false,
    volumeKeys: false,
    closeToTray: false,
    updater: false,
  },
};

export const abilitiesOf = (platform: Platform): Abilities =>
  ABILITIES[platform];

/** `web` first: a browser on an Android phone also says "Android". */
export function platformOf(web: boolean, userAgent: string): Platform {
  if (web) return "web";
  return userAgent.includes("Android") ? "android" : "windows";
}

export const platform = platformOf(__WEB__, navigator.userAgent);
export const can = abilitiesOf(platform);
