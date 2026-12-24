// The web version's Content Security Policy. Books are untrusted and foliate
// opens them in frames that share the page's origin, so without a policy a
// script in a book reaches the page (samples/generated/scripted.epub shows
// it). Tauri adds the apps' policy itself; GitHub Pages sends no headers, so
// the web page carries its own in a meta tag, taken from the apps' policy.

export type Csp = Record<string, string>;

/** Reached only by the apps: Tauri's own addresses, and Drive, which the
 *  web version does not use. */
const APP_ONLY = new Set([
  "ipc:",
  "http://ipc.localhost",
  "asset:",
  "http://asset.localhost",
  "https://www.googleapis.com",
]);

export function webCsp(app: Csp): string {
  if (app["script-src"] !== "'self'")
    throw new Error(
      `script-src must be 'self', or a book's scripts can run: ${app["script-src"]}`,
    );
  return Object.entries(app)
    .map(([name, sources]) =>
      [name, ...sources.split(" ").filter((s) => !APP_ONLY.has(s))].join(" "),
    )
    .join("; ");
}

const tag = (policy: string) =>
  `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;

/** Right after the charset: a meta policy covers only what follows it. */
export function addWebCsp(html: string, policy: string): string {
  const charset = /<meta charset="[^"]*"\s*\/?>/i;
  if (!charset.test(html))
    throw new Error("index.html has no charset tag to put the policy after");
  return html.replace(charset, (found) => `${found}\n    ${tag(policy)}`);
}

/** What is wrong with a built page, or null. */
export function findPolicyProblem(html: string, policy: string): string | null {
  const at = html.indexOf(tag(policy));
  if (at < 0) return "the page has no security policy, or not the expected one";
  return /<(script|link|style)\b/i.test(html.slice(0, at))
    ? "a script or style comes before the policy"
    : null;
}
