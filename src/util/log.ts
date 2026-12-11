// Results and failures go to the Tauri log as one line each (stdout on desktop,
// logcat on Android), so a run can be read without looking at the screen.
import { error as logError, info as logInfo } from "@tauri-apps/plugin-log";

export function logResult(tag: string, result: unknown): void {
  void logInfo(`${tag} ${JSON.stringify(result)}`);
}

export function logFailure(tag: string, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  void logError(`${tag} ${message}`);
  return message;
}
