// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fillTemplate, parseFeed } from "./feed";

// Shaped like Project Gutenberg's feeds (checked 2026-12-13), cut down.
const ATOM_SEARCH = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opds="http://opds-spec.org/2010/catalog">
<title>Books: alice</title>
<link rel="search" type="application/opensearchdescription+xml" href="https://www.gutenberg.org/catalog/osd-books.xml"/>
<link rel="next" type="application/atom+xml;profile=opds-catalog" href="/ebooks/search.opds/?query=alice&amp;start_index=26"/>
<entry>
<title>Alice's Adventures in Wonderland</title>
<content type="text">Lewis Carroll</content>
<link type="application/atom+xml;profile=opds-catalog" rel="subsection" href="/ebooks/11.opds"/>
<link type="image/png" rel="http://opds-spec.org/image/thumbnail" href="data:image/png;base64,AAAA"/>
</entry>
</feed>`;

const ATOM_BOOK = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opds="http://opds-spec.org/2010/catalog">
<title>Alice</title>
<entry>
<title>Alice's Adventures in Wonderland</title>
<content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>This edition has images.</p><p>Title: Alice</p></div></content>
<author><name>Carroll, Lewis</name></author>
<link type="application/epub+zip" rel="http://opds-spec.org/acquisition" title="EPUB3 (E-readers incl. Send-to-Kindle)" length="189249" href="https://www.gutenberg.org/ebooks/11.epub3.images"/>
<link type="application/x-mobipocket-ebook" rel="http://opds-spec.org/acquisition" title="Kindles (kf8)" href="https://www.gutenberg.org/ebooks/11.kf8.images"/>
<link type="image/jpeg" rel="http://opds-spec.org/image" href="/cache/epub/11/pg11.cover.medium.jpg"/>
<link type="image/jpeg" rel="http://opds-spec.org/image/thumbnail" href="/cache/epub/11/pg11.cover.small.jpg"/>
</entry>
<entry>
<title>For sale</title>
<link type="application/epub+zip" rel="http://opds-spec.org/acquisition/buy" href="/buy/1"/>
</entry>
</feed>`;

// Shaped like the Internet Archive's OPDS 2 feed (checked 2026-12-13).
const OPDS2 = JSON.stringify({
  metadata: { title: "Search" },
  links: [
    {
      rel: "search",
      href: "https://archive.org/services/opds/catalog{?query}&type=search",
      type: "application/opds+json",
      templated: true,
    },
  ],
  navigation: [{ href: "catalog?nav_key=page_ebooks", title: "eBooks" }],
  publications: [
    {
      metadata: { title: "Loaned book", author: "Someone" },
      links: [
        {
          rel: "http://opds-spec.org/acquisition/borrow",
          type: "application/opds-publication+json",
          href: "https://archive.org/services/loans/x",
        },
      ],
    },
    {
      metadata: {
        title: "Free book",
        author: [{ name: "A. Writer" }, "B. Writer"],
        description: "400 p.<br><br>former call number: D-6",
      },
      links: [
        {
          rel: "http://opds-spec.org/acquisition/sample",
          type: "text/html",
          href: "https://archive.org/details/x",
        },
        {
          rel: "http://opds-spec.org/acquisition/open-access",
          type: "application/pdf",
          title: "Internet Archive",
          href: "https://archive.org/services/opds/book/x?glob_pattern=*.pdf",
        },
      ],
      images: [{ href: "https://archive.org/cover.jpg", type: "image/jpeg" }],
    },
  ],
});

describe("parseFeed", () => {
  it("reads an Atom feed's navigation, next page and search", () => {
    const feed = parseFeed(
      ATOM_SEARCH,
      "application/atom+xml; charset=UTF-8",
      "https://www.gutenberg.org/ebooks/search.opds/?query=alice",
    );
    expect(feed.title).toBe("Books: alice");
    expect(feed.navigation).toEqual([
      {
        title: "Alice's Adventures in Wonderland",
        href: "https://www.gutenberg.org/ebooks/11.opds",
        summary: "Lewis Carroll",
      },
    ]);
    expect(feed.next).toBe(
      "https://www.gutenberg.org/ebooks/search.opds/?query=alice&start_index=26",
    );
    expect(feed.search).toEqual({
      kind: "openSearch",
      href: "https://www.gutenberg.org/catalog/osd-books.xml",
    });
  });

  it("keeps only free downloads Readmax opens, with absolute links", () => {
    const feed = parseFeed(
      ATOM_BOOK,
      "application/atom+xml",
      "https://www.gutenberg.org/ebooks/11.opds",
    );
    expect(feed.publications).toEqual([
      {
        title: "Alice's Adventures in Wonderland",
        authors: ["Carroll, Lewis"],
        summary: "This edition has images. Title: Alice",
        cover: "https://www.gutenberg.org/cache/epub/11/pg11.cover.small.jpg",
        downloads: [
          {
            href: "https://www.gutenberg.org/ebooks/11.epub3.images",
            type: "application/epub+zip",
            label: "EPUB3 (E-readers incl. Send-to-Kindle)",
          },
        ],
      },
    ]);
    expect(feed.hidden).toBe(1);
  });

  it("reads OPDS 2 JSON the same way", () => {
    const feed = parseFeed(
      OPDS2,
      "application/opds+json",
      "https://archive.org/services/opds/catalog?query=x",
    );
    expect(feed.title).toBe("Search");
    expect(feed.navigation).toEqual([
      {
        title: "eBooks",
        href: "https://archive.org/services/opds/catalog?nav_key=page_ebooks",
      },
    ]);
    expect(feed.publications.map((p) => [p.title, p.authors])).toEqual([
      ["Free book", ["A. Writer", "B. Writer"]],
    ]);
    // The link's title names the site, not the format.
    expect(feed.publications[0].downloads.map((d) => d.label)).toEqual(["PDF"]);
    expect(feed.publications[0].summary).toBe("400 p. former call number: D-6");
    expect(feed.publications[0].cover).toBe("https://archive.org/cover.jpg");
    expect(feed.hidden).toBe(1);
    expect(feed.search).toEqual({
      kind: "template",
      template: "https://archive.org/services/opds/catalog{?query}&type=search",
    });
  });

  it("fails loudly on a page that is not a feed", () => {
    expect(() =>
      parseFeed(
        "<!DOCTYPE html><html><title>404</title></html>",
        "text/html",
        "https://x.org/",
      ),
    ).toThrow(/not a catalog feed/);
  });
});

describe("fillTemplate", () => {
  it("fills OPDS 2 and OpenSearch templates", () => {
    expect(
      fillTemplate("https://a.org/s{?query}&type=search", "jane austen"),
    ).toBe("https://a.org/s?query=jane%20austen&type=search");
    expect(
      fillTemplate(
        "https://a.org/s?q={searchTerms}&start={startIndex?}",
        "a&b",
      ),
    ).toBe("https://a.org/s?q=a%26b&start=");
  });
});
