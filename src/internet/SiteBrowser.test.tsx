// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const native = vi.hoisted(() => ({
  open: null as null | (() => void),
  placed: 0,
  page: null as null | ((note: { url?: string; title?: string }) => void),
}));

vi.mock("./api", () => ({
  boundsOf: () => ({ x: 0, y: 0, width: 100, height: 100 }),
  listenToSite: async (_folder: unknown, onPage: typeof native.page) => {
    native.page = onPage;
    return () => undefined;
  },
  openSite: () =>
    new Promise<void>((resolve) => {
      native.open = resolve;
    }),
  placeSite: async () => {
    native.placed += 1;
  },
  showSite: async () => undefined,
  siteBack: async () => true,
  reloadSite: async () => undefined,
  closeSite: async () => undefined,
  siteInBrowser: async () => undefined,
}));
vi.mock("../ui/useBackLayer", () => ({ useBackLayer: () => undefined }));
vi.mock("../util/log", () => ({
  logFailure: (_t: string, e: unknown) => String(e),
}));

// jsdom has no ResizeObserver; this one reports once, at once, as browsers do.
class OnceObserver {
  constructor(private readonly report: () => void) {}
  observe() {
    this.report();
  }
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", OnceObserver);
vi.stubGlobal("requestAnimationFrame", (f: () => void) => {
  f();
  return 0;
});

const { SiteBrowser } = await import("./SiteBrowser");

afterEach(() => {
  document.body.innerHTML = "";
});

describe("SiteBrowser", () => {
  it("does not place the web view before it exists", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    act(() => {
      createRoot(host).render(
        <SiteBrowser
          site={{ id: "s", title: "Site", url: "https://example.org/" }}
          folderId={1}
          covered={false}
          onOpen={() => undefined}
          onClose={() => undefined}
        />,
      );
    });
    expect(native.placed).toBe(0);
    await act(async () => native.open?.());
    window.dispatchEvent(new Event("resize"));
    expect(native.placed).toBe(1);
  });

  it("still names the page on screen when the user comes back to it", async () => {
    const show = async () => {
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      await act(async () =>
        root.render(
          <SiteBrowser
            site={{ id: "s2", title: "Site", url: "https://example.org/" }}
            folderId={1}
            covered={false}
            onOpen={() => undefined}
            onClose={() => undefined}
          />,
        ),
      );
      return { host, root };
    };
    const first = await show();
    await act(async () => native.open?.());
    act(() => native.page?.({ url: "https://other.example/", title: "Other" }));
    act(() => first.root.unmount());
    const where = (await show()).host.querySelector(".site-where");
    expect(where?.textContent).toBe("Otherother.example");
  });

  it("shows the host once when the page has no other title", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () =>
      createRoot(host).render(
        <SiteBrowser
          site={{
            id: "s3",
            title: "example.org",
            url: "https://example.org/",
          }}
          folderId={1}
          covered={false}
          onOpen={() => undefined}
          onClose={() => undefined}
        />,
      ),
    );
    expect(host.querySelector(".site-where")?.textContent).toBe("example.org");
  });
});
