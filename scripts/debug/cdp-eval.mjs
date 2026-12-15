// Evaluates a JavaScript expression in a page of a running Readmax debug
// build, over raw Chrome DevTools Protocol, and prints the result.
//   node scripts/debug/cdp-eval.mjs <port> <url-part> "<expression>"
// <url-part> picks the page: tauri.localhost for Readmax's own page, or part
// of a site's address for the Internet tab's web view. See CLAUDE.md,
// "Driving a debug build", for how to open the port.
const [port, urlPart, expression] = process.argv.slice(2);
if (!port || !urlPart || !expression) {
  console.error(
    'usage: node scripts/debug/cdp-eval.mjs <port> <url-part> "<expression>"',
  );
  process.exit(2);
}
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = pages.find((p) => p.url.includes(urlPart));
if (!page) {
  console.error(
    `no page matches ${urlPart}: ${pages.map((p) => p.url).join(", ")}`,
  );
  process.exit(1);
}
const sock = new WebSocket(page.webSocketDebuggerUrl);
sock.onopen = () =>
  sock.send(
    JSON.stringify({
      id: 1,
      method: "Runtime.evaluate",
      params: { expression, awaitPromise: true, returnByValue: true },
    }),
  );
sock.onmessage = (m) => {
  const reply = JSON.parse(m.data);
  if (reply.id !== 1) return;
  const { result, exceptionDetails } = reply.result ?? {};
  if (exceptionDetails) {
    console.error(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    );
    process.exitCode = 1;
  } else
    console.log(
      typeof result?.value === "string"
        ? result.value
        : JSON.stringify(result?.value),
    );
  sock.close();
};
sock.onerror = (e) => {
  console.error(`websocket: ${e.message}`);
  process.exit(1);
};
