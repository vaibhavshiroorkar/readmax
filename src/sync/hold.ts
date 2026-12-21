// No sync may start while the account is being switched: a run that began
// with the old account must not write its caches after they were cleared,
// nor finish with the new account's token.
let held = false;

export function syncHeld(): boolean {
  return held;
}

export function holdSync(on: boolean) {
  held = on;
}
