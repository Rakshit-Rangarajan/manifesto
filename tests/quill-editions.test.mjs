import assert from "node:assert/strict";
import test from "node:test";
import {
 BASE_EDITIONS, EDITION_INDEX_URL, isEditionDate, loadLatestEdition, mergeEditionIndexes, parseEdition, parseEditionIndex,
} from "../app/blogs/editions.mjs";

const url = date => `https://res.cloudinary.com/qib9rawb/raw/upload/v123/wandering-quill/${date}.json`;
const next = { date: "2026-12-01", url: url("2026-12-01") };
const issue = (date, links = []) => ({ date, pages: [["Front Page", "Headline", "First paragraph", "Second paragraph", links]] });

test("stable manifest exposes new and historical dates, newest first", () => {
 assert.match(EDITION_INDEX_URL, /\/v1\/wandering-quill\/index\.json$/);
 assert.deepEqual(parseEditionIndex({ version: 1, editions: [BASE_EDITIONS[1], next] }), [next, ...BASE_EDITIONS]);
 assert.equal(isEditionDate("2027-02-29"), false);
 assert.equal(isEditionDate("2028-02-29"), true);
});

test("invalid, mismatched and outside URLs cannot enter the archive", () => {
 const badEntries = [
  { date: "2026-12-04", url: "https://example.com/2026-12-04.json" },
  { date: "2026-12-03", url: url("2026-12-01") },
  { date: "2026-12-02", url: url("2026-12-02") + "?redirect=elsewhere" },
  { date: "2026-02-30", url: url("2026-02-30") },
 ];
 assert.throws(() => parseEditionIndex({ version: 1, editions: badEntries }), /Empty/);
 assert.throws(() => parseEditionIndex({ version: 2, editions: [next] }), /Invalid/);
 assert.deepEqual(parseEditionIndex({ version: 1, editions: [...badEntries, next, next] }), [next, ...BASE_EDITIONS]);
});

test("legacy full date strings are compatible and unsafe source links are removed", () => {
 const raw = issue("Friday, 27 November 2026", [["Primary", "https://example.com/"], ["Unsafe", "javascript:alert(1)"]]);
 assert.deepEqual(parseEdition(raw, "2026-11-27").pages[0][4], [["Primary", "https://example.com/"]]);
 assert.throws(() => parseEdition(raw, "2026-11-26"), /Invalid edition date/);
 assert.throws(() => parseEdition({ date: next.date, pages: [["Short"]] }, next.date), /Invalid edition page/);
});

test("latest valid issue wins without ever requesting previous issues", async () => {
 const urls = [];
 const edition = await loadLatestEdition([next, ...BASE_EDITIONS], new AbortController().signal, async requested => {
  urls.push(requested);
  return issue(next.date);
 });
 assert.equal(edition.date, next.date);
 assert.deepEqual(urls, [next.url]);
});

test("a missing or corrupted new edition falls back to the most recent working edition", async () => {
 const urls = [];
 const edition = await loadLatestEdition([next, ...BASE_EDITIONS], new AbortController().signal, async requested => {
  urls.push(requested);
  if (requested === next.url) return issue("2026-12-02");
  return issue(BASE_EDITIONS[0].date);
 });
 assert.equal(edition.date, BASE_EDITIONS[0].date);
 assert.deepEqual(urls, [next.url, BASE_EDITIONS[0].url]);
});

test("an aborted request does not try another public URL", async () => {
 const controller = new AbortController();
 controller.abort();
 await assert.rejects(() => loadLatestEdition([next, ...BASE_EDITIONS], controller.signal, async () => {
  assert.fail("must not fetch");
 }), /stopped/);
});

test("daily media only accepts attributed per-desk illustrations on approved hosts", () => {
 const animation = {
  src: "https://upload.wikimedia.org/wikipedia/commons/0/00/example.gif",
  width: 300, height: 200, alt: "Alt", caption: "Caption", credit: "Credit",
  source: "https://commons.wikimedia.org/wiki/File:Example.gif",
  license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
 };
 const raw = { ...issue(next.date), media: { "Front Page": animation, "Other desk": animation } };
 assert.deepEqual(parseEdition(raw, next.date).media, { "Front Page": animation });
 assert.equal(parseEdition({ ...raw, media: { "Front Page": { ...animation, src: "https://example.com/test.gif" } } }, next.date).media, undefined);
});

test("an older CDN response cannot discard already known dates; fresh URLs win duplicates", () => {
 const successor = { date: "2026-12-02", url: url("2026-12-02") };
 const corrected = { ...BASE_EDITIONS[0], url: url(BASE_EDITIONS[0].date) };
 assert.deepEqual(mergeEditionIndexes([next, ...BASE_EDITIONS], [corrected, successor, BASE_EDITIONS[1]]),
  [successor, next, corrected, BASE_EDITIONS[1]]);
 assert.deepEqual(mergeEditionIndexes([next, ...BASE_EDITIONS], BASE_EDITIONS), [next, ...BASE_EDITIONS]);
});
