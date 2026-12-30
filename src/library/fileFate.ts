import { can } from "../platform/abilities";

/** What removing a book does to its file. */
export const FILE_FATE = can.folders
  ? "Your files stay on your device."
  : "What this browser keeps of it goes too. The file you added stays where it is.";
