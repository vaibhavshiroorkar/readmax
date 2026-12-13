import type { FoliateView } from "./foliate";

/** Goes to a contents link. foliate-js logs and swallows a link it cannot
 *  resolve, so the tap would do nothing; this turns that into an error. */
export async function jumpTo(
  view: Pick<FoliateView, "goTo">,
  href: string,
): Promise<void> {
  const resolved = await view.goTo(href);
  if (resolved == null)
    throw new Error(`This book's contents link "${href}" leads nowhere.`);
}
