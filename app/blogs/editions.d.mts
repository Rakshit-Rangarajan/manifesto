export type EditionEntry = { date: string; url: string };
export type EditionIllustration = {
 src: string; width: number; height: number; alt: string; caption: string;
 credit: string; source: string; license: string; licenseUrl: string;
};
export type Edition = {
 date: string;
 pages: [string, string, string, string, [string, string][]][];
 media?: Record<string, EditionIllustration>;
};
export const EDITION_INDEX_URL: string;
export const BASE_EDITIONS: EditionEntry[];
export function isEditionDate(date: unknown): date is string;
export function mergeEditionIndexes(cached: EditionEntry[], fresh: EditionEntry[]): EditionEntry[];
export function parseEditionIndex(raw: unknown): EditionEntry[];
export function parseEdition(raw: unknown, expectedDate: string): Edition;
export function fetchEditionJson(url: string, signal: AbortSignal, options?: RequestInit): Promise<unknown>;
export function loadLatestEdition(entries: EditionEntry[], signal: AbortSignal): Promise<Edition>;
