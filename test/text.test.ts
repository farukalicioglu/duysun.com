import { describe, expect, it } from "vitest";
import {
  canonicalLanguage,
  fold,
  ftsQuery,
  linkify,
  normalizeTag,
  parseTags,
  validateUsername,
  validHttpUrl,
} from "../src/lib/text";

describe("text helpers", () => {
  it("folds Turkish text for search", () => {
    expect(fold("Yazılım")).toBe("yazilim");
    expect(fold("İSTANBUL")).toBe("istanbul");
    expect(fold("Çağrı Şükrü Öğün")).toBe("cagri sukru ogun");
  });

  it("normalises tags keeping Turkish letters", () => {
    expect(normalizeTag("  #Yazılım ")).toBe("yazılım");
    expect(normalizeTag("IŞIK")).toBe("ışık");
    expect(normalizeTag("Cloud Flare_Workers")).toBe("cloud-flare-workers");
    expect(normalizeTag("<script>")).toBe("script");
    expect(normalizeTag("!!!")).toBeNull();
    expect(parseTags("a, b  a,B")).toEqual(["a", "b"]);
  });

  it("linkifies only http(s) urls and trims punctuation", () => {
    const s = linkify("bak: https://example.com/x). ve javascript:alert(1)");
    expect(s.filter((x) => x.kind === "link")).toEqual([
      { kind: "link", text: "https://example.com/x", href: "https://example.com/x" },
    ]);
    expect(linkify("(https://tr.wikipedia.org/wiki/A_(b))")[1]).toMatchObject({
      kind: "link",
      href: "https://tr.wikipedia.org/wiki/A_(b)",
    });
  });

  it("validates urls, languages, usernames and fts queries", () => {
    expect(validHttpUrl("ftp://x.com")).toBeNull();
    expect(validHttpUrl("https://user:pw@x.com")).toBeNull();
    expect(validHttpUrl("https://duysun.com/a")).toBe("https://duysun.com/a");
    expect(canonicalLanguage("pt-br")).toBe("pt-BR");
    expect(canonicalLanguage("türkçe")).toBeNull();
    expect(validateUsername("Deniz_1")).toEqual({ ok: true, value: "deniz_1" });
    expect(validateUsername("admin").ok).toBe(false);
    expect(validateUsername("ab").ok).toBe(false);
    expect(ftsQuery('Yazılım "OR" *')).toBe('"yazilim"* "or"*');
    expect(ftsQuery("!!")).toBeNull();
  });
});
