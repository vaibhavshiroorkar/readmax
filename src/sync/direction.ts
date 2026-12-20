/** This device's role under the account's current rule. */
export type Direction = "both" | "send" | "receive";

/** This device writes its files to Drive. */
export const sends = (d: Direction = "both") => d !== "receive";
/** The other devices' changes apply here. */
export const receives = (d: Direction = "both") => d !== "send";
