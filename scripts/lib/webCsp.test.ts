// A book can carry scripts. On the web nothing but this policy stops them, so
// a page without it, or with a loose script rule, hands them the whole page
// (found on the live web reader, 2026-12-24).
import { describe, expect, it } from "vitest";
import tauri from "../../src-tauri/tauri.conf.json" with { type: "json" };
import { addWebCsp, findPolicyProblem, webCsp } from "./webCsp.ts";

const app = tauri.app.security.csp;

function directives(policy: string): Record<string, string> {
  return Object.fromEntries(
    policy.split("; ").map((d) => {
      const [name, ...sources] = d.split(" ");
      return [name, sources.join(" ")];
    }),
  );
}

describe("webCsp", () => {
  it("runs only the page's own script files", () => {
    expect(directives(webCsp(app))["script-src"]).toBe("'self'");
  });

  it("takes every rule from the app's policy", () => {
    expect(Object.keys(directives(webCsp(app)))).toEqual(Object.keys(app));
  });

  it("leaves out what only the apps reach", () => {
    expect(directives(webCsp(app))["connect-src"]).toBe("'self' blob:");
    expect(webCsp(app)).not.toMatch(/ipc:|asset:|localhost|googleapis/);
  });

  it("refuses an app policy that lets other scripts run", () => {
    expect(() =>
      webCsp({ ...app, "script-src": "'self' 'unsafe-inline'" }),
    ).toThrow(/script-src/);
  });
});

describe("addWebCsp", () => {
  it("puts the policy ahead of every script and style", () => {
    const html = addWebCsp(
      '<html><head><meta charset="UTF-8" /><link href="a.css"><script src="a.js"></script></head></html>',
      "script-src 'self'",
    );
    const at = html.indexOf(
      `<meta http-equiv="Content-Security-Policy" content="script-src 'self'" />`,
    );
    expect(at).toBeGreaterThan(html.indexOf("charset"));
    expect(at).toBeLessThan(html.indexOf("<link"));
    expect(at).toBeLessThan(html.indexOf("<script"));
  });

  it("fails on a page it cannot protect", () => {
    expect(() => addWebCsp("<html></html>", "script-src 'self'")).toThrow(
      /charset/,
    );
  });
});

describe("findPolicyProblem", () => {
  const policy = webCsp(app);
  const page = (head: string) =>
    `<html><head><meta charset="UTF-8" />${head}</head></html>`;

  it("passes a built page that carries the policy", () => {
    const html = addWebCsp(page('<script src="a.js"></script>'), policy);
    expect(findPolicyProblem(html, policy)).toBeNull();
  });

  it("reports a built page without it", () => {
    expect(findPolicyProblem(page(""), policy)).toMatch(/no security policy/);
  });

  it("reports a script ahead of it, which it would not cover", () => {
    const html = addWebCsp(page(""), policy).replace(
      "<head>",
      '<head><script src="a.js"></script>',
    );
    expect(findPolicyProblem(html, policy)).toMatch(/before the policy/);
  });
});
