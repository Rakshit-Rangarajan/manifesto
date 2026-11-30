const PREFIX = "https://res.cloudinary.com/qib9rawb/raw/upload/";
export const EDITION_INDEX_URL = PREFIX + "v1/wandering-quill/index.json";
export const BASE_EDITIONS = [
 { date: "2026-11-27", url: PREFIX + "v1795749099/wandering-quill/2026-11-27.json" },
 { date: "2026-11-26", url: PREFIX + "v1795749995/wandering-quill/2026-11-26.json" },
];

export function isEditionDate(date) {
 if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
 const parsed = new Date(date + "T00:00:00Z");
 return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

export function mergeEditionIndexes(cached, fresh) {
 return Array.from(new Map([...cached, ...fresh].map(entry => [entry.date, entry])).values())
  .sort((a, b) => b.date.localeCompare(a.date));
}

export function parseEditionIndex(raw) {
 if (raw?.version !== 1 || !Array.isArray(raw.editions)) throw new Error("Invalid edition index");
 const entries = new Map();
 for (const entry of raw.editions) {
  if (!isEditionDate(entry?.date) || typeof entry.url !== "string" || !entry.url.startsWith(PREFIX)) continue;
  const path = entry.url.slice(PREFIX.length);
  if (!/^v[0-9]+\/wandering-quill\/\d{4}-\d{2}-\d{2}\.json$/.test(path) ||
      !path.endsWith("/" + entry.date + ".json")) continue;
  if (!entries.has(entry.date)) entries.set(entry.date, { date: entry.date, url: entry.url });
 }
 if (!entries.size) throw new Error("Empty edition index");
 for (const entry of BASE_EDITIONS) {
  if (!entries.has(entry.date)) entries.set(entry.date, entry);
 }
 return Array.from(entries.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function isHttpsLink(url) {
 try {
  const parsed = new URL(url);
  return parsed.protocol === "https:" && !parsed.username && !parsed.password;
 } catch { return false; }
}

const ENGLISH_MONTHS = "January February March April May June July August September October November December".split(" ");

function normalizeEditionDate(date) {
 if (isEditionDate(date)) return date;
 if (typeof date !== "string") return null;
 // Legacy files carry full English labels; parse explicitly so the viewer's
 // time zone does not shift the publication date to the preceding day.
 const found = date.match(/^[A-Za-z]+, (\d{1,2}) ([A-Za-z]+) (\d{4})$/);
 if (!found) return null;
 const [, day, monthName, year] = found;
 const month = ENGLISH_MONTHS.indexOf(monthName) + 1;
 const iso = year + "-" + String(month).padStart(2, "0") + "-" + day.padStart(2, "0");
 return isEditionDate(iso) ? iso : null;
}

function parseIllustration(item) {
 if (!item || !["src", "alt", "caption", "credit", "source", "license", "licenseUrl"].every(
  name => typeof item[name] === "string" && item[name].trim().length > 0) ||
  !["width", "height"].every(name => Number.isInteger(item[name]) && item[name] >= 1 && item[name] <= 4000) ||
  ![item.src, item.source, item.licenseUrl].every(isHttpsLink)) return null;
 const image = new URL(item.src);
 const knownHost = image.hostname === "upload.wikimedia.org" ||
  (image.hostname === "res.cloudinary.com" && image.pathname.startsWith("/qib9rawb/image/upload/"));
 if (!knownHost || !/\.(gif|webp)$/i.test(image.pathname)) return null;
 const { src, width, height, alt, caption, credit, source, license, licenseUrl } = item;
 return { src, width, height, alt, caption, credit, source, license, licenseUrl };
}

export function parseEdition(raw, expectedDate) {
 const date = normalizeEditionDate(raw?.date);
 if (date !== expectedDate || !Array.isArray(raw?.pages) || raw.pages.length < 1 || raw.pages.length > 20) {
  throw new Error("Invalid edition date or pages");
 }
 const names = new Set();
 const pages = raw.pages.map(page => {
  if (!Array.isArray(page) || page.length !== 5 ||
      page.slice(0, 4).some(field => typeof field !== "string" || !field.trim()) ||
      !Array.isArray(page[4]) || names.has(page[0])) throw new Error("Invalid edition page");
  names.add(page[0]);
  const links = page[4].filter(link => Array.isArray(link) && link.length === 2 &&
   typeof link[0] === "string" && link[0].trim() && typeof link[1] === "string" && isHttpsLink(link[1]));
  return [...page.slice(0, 4), links];
 });
 const validMedia = [];
 if (raw.media && typeof raw.media === "object" && !Array.isArray(raw.media)) {
  for (const desk of names) {
   if (!Object.hasOwn(raw.media, desk)) continue;
   const illustration = parseIllustration(raw.media[desk]);
   if (illustration) validMedia.push([desk, illustration]);
  }
 }
 return { date: expectedDate, pages, media: validMedia.length ? Object.fromEntries(validMedia) : undefined };
}

export async function fetchEditionJson(url, signal, options = {}) {
 const controller = new AbortController();
 const abort = () => controller.abort();
 if (signal?.aborted) abort();
 signal?.addEventListener("abort", abort, { once: true });
 const timeout = setTimeout(abort, 7000);
 try {
  const response = await fetch(url, { ...options, signal: controller.signal });
  if (!response.ok) throw new Error("Edition request failed");
  return await response.json();
 } finally {
  clearTimeout(timeout);
  signal?.removeEventListener("abort", abort);
 }
}

export async function loadLatestEdition(entries, signal, load = fetchEditionJson) {
 // A bad new object must not hide the preceding edition. Bound the number of
 // attempts; two guaranteed historical keys remain available if the index is bad.
 const candidates = Array.from(new Map([...entries.slice(0, 4), ...BASE_EDITIONS].map(e => [e.url, e])).values());
 for (const entry of candidates) {
  if (signal?.aborted) throw new Error("Edition request stopped");
  try {
   return parseEdition(await load(entry.url, signal), entry.date);
  } catch {
   if (signal?.aborted) throw new Error("Edition request stopped");
  }
 }
 throw new Error("No edition temporarily available");
}
