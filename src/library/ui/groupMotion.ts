import { useState } from "react";

const depth = (path: string | null) =>
  path === null ? 0 : path.split("/").length;

/** The entrance class for a group's contents, from the group shown before
 *  (`from`) to the one shown now (`to`); null is the top level. */
export function groupMotion(from: string | null, to: string | null): string {
  if (from === to) return "";
  const step = depth(to) - depth(from);
  if (step > 0) return "group-in-deeper";
  if (step < 0) return "group-in-up";
  return "group-in-same";
}

/** groupMotion for the group shown now, against the last one rendered.
 *  Kept in state, React's pattern for a value derived from the last prop. */
export function useGroupMotion(path: string | null): string {
  const [last, setLast] = useState(path);
  const [motion, setMotion] = useState("");
  if (last !== path) {
    setLast(path);
    setMotion(groupMotion(last, path));
  }
  return motion;
}
