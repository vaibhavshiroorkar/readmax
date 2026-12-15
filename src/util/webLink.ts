// Links the user types for a catalog or a site: http and https only, so a
// saved entry can never make Readmax open a local file or run a script.

const MESSAGE = "Enter a web link, starting with http:// or https://.";

/** The parsed link. With `bareHost`, "example.org" means https. */
export function webLink(link: string, bareHost = false): URL {
  let text = link.trim();
  if (bareHost && !text.includes("://")) text = `https://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(MESSAGE);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new Error(MESSAGE);
  return url;
}
