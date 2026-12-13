import { describe, expect, it } from "vitest";
import { coverPage } from "./opening";

const sections = (...ids: string[]) => ids.map((id) => ({ id }));

describe("where a new book opens", () => {
  it("opens on the cover page its guide or landmarks name", () => {
    // As "Welcome to the NHK!" (TokyoPop, 2007): a guide cover reference, and
    // a "text" reference that skipped four pages past it.
    expect(
      coverPage({
        landmarks: [
          { type: ["cover"], href: "OEBPS/cover.xhtml" },
          { type: ["text"], href: "OEBPS/section2.xhtml" },
        ],
        sections: sections("OEBPS/cover.xhtml", "OEBPS/title.xhtml"),
      }),
    ).toBe("OEBPS/cover.xhtml");
  });

  it("ignores a cover landmark that points at the image, not a page", () => {
    expect(
      coverPage({
        landmarks: [{ type: ["cover"], href: "OEBPS/images/cover.jpg" }],
        sections: sections("OEBPS/text.xhtml"),
      }),
    ).toBeNull();
  });

  it("takes a first page named cover when nothing marks it", () => {
    expect(
      coverPage({
        landmarks: null,
        sections: [{ id: "Text/Cover.xhtml" }, { id: "Text/ch1.xhtml" }],
      }),
    ).toBe("Text/Cover.xhtml");
    expect(
      coverPage({
        sections: [
          { id: "Text/nav.xhtml", linear: "no" },
          { id: "Text/cover.xhtml" },
        ],
      }),
    ).toBe("Text/cover.xhtml");
  });

  it("uses a guide cover when the navigation landmark only points to art", () => {
    expect(
      coverPage({
        landmarks: [{ type: ["cover"], href: "Images/jacket.png" }],
        resources: {
          guide: [{ type: ["Cover"], href: "Text/front.xhtml#caption" }],
        },
        sections: [
          { id: "Text/front.xhtml", linear: "no" },
          { id: "Text/ch1.xhtml" },
        ],
      }),
    ).toBe("Text/front.xhtml");
  });

  it("uses a manifest cover reference when it names a spine page", () => {
    expect(
      coverPage({
        resources: { cover: { href: "Text/jacket.xhtml" } },
        sections: sections("Text/jacket.xhtml", "Text/ch1.xhtml"),
      }),
    ).toBe("Text/jacket.xhtml");
  });

  it("finds a non-linear front cover before the first reading page", () => {
    expect(
      coverPage({
        sections: [
          { id: "nav.xhtml", linear: "no" },
          { id: "Text/front-cover.xhtml", linear: "no" },
          { id: "Text/ch1.xhtml" },
        ],
      }),
    ).toBe("Text/front-cover.xhtml");
  });

  it("finds nothing in a book without a cover page", () => {
    expect(
      coverPage({ sections: sections("ch1.xhtml", "cover-notes.xhtml") }),
    ).toBeNull();
  });

  it("leaves PDFs alone: their pages are numbered, not named", () => {
    expect(coverPage({ sections: [{ id: 0 }, { id: 1 }] })).toBeNull();
  });
});
