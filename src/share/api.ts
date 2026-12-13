// Share my library: Windows serves picked folders to the phone, which
// pairs with a code (docs/superpowers/specs/2026-12-14-share-my-library-design.md).
import { invoke } from "@tauri-apps/api/core";

export interface ShareStatus {
  on: boolean;
  folders: number[];
  /** "192.168.1.20:41751", for the phone to type. */
  address: string | null;
  code: string | null;
  /** The start of the certificate's fingerprint, to compare on the phone. */
  fingerprint: string | null;
  devices: number;
}

export interface Paired {
  url: string;
  fingerprint: string;
}

export const shareStatus = () => invoke<ShareStatus>("share_status");
export const shareSet = (on: boolean, folders: number[]) =>
  invoke<ShareStatus>("share_set", { on, folders });
export const shareNewCode = () => invoke<ShareStatus>("share_new_code");
export const shareForgetDevices = () =>
  invoke<ShareStatus>("share_forget_devices");
export const sharePair = (address: string, code: string) =>
  invoke<Paired>("share_pair", { address, code });
