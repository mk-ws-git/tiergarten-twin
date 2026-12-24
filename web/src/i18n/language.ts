/**
 * German and English. Every text is written in English where it is used, inside t("…"), and
 * german.ts holds its German version under the English words. A text without one stays English.
 */
import { Fragment, type ReactNode, createElement, useSyncExternalStore } from "react";
import { GERMAN } from "./german.ts";

export type Language = "en" | "de";
export const LANGUAGES: Record<Language, string> = { en: "English", de: "Deutsch" };
const KEY = "language";

function first(): Language {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "de") return saved;
    return navigator.language.toLowerCase().startsWith("de") ? "de" : "en";
  } catch {
    return "en";   // no browser, as in the tests, or one that keeps nothing
  }
}

let current = first();
const listeners = new Set<() => void>();

export const language = () => current;
export const locale = () => (current === "de" ? "de-DE" : "en-GB");

export function setLanguage(next: Language) {
  current = next;
  try { localStorage.setItem(KEY, next); } catch { /* it then lasts until the page closes */ }
  for (const listener of listeners) listener();
}

/** Renders the component again when the language changes, and with it everything inside. */
export const useLanguage = () => useSyncExternalStore((listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
}, language);

const FORMATS = { en: new Intl.NumberFormat("en-GB"), de: new Intl.NumberFormat("de-DE") };
export const number = { format: (value: number) => FORMATS[current].format(value) };
/** A number with a set count of decimals, with a comma in German. */
export const fixed = (value: number, decimals: number) =>
  value.toLocaleString(locale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false });

type Simple = string | number | boolean | null | undefined;
type Wrap = (text: ReactNode) => ReactNode;

/**
 * A text in the chosen language. {name} stands for a value and <a>…</a> for an element around
 * words: t("Read the <a>source</a> of {year}", { year, a: (text) => <a href={url}>{text}</a> }).
 */
export function t(english: string, values?: Record<string, Simple>): string;
export function t(english: string, values: Record<string, ReactNode | Wrap>): ReactNode;
export function t(english: string, values: Record<string, ReactNode | Wrap> = {}): ReactNode {
  const [, before, words, after] = english.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  const message = before + (current === "de" ? (GERMAN[words] ?? words).replace(/ (?=%|°C)/g, "\u00a0") : words) + after;
  const parts = fill(message, values);
  if (parts.every((part) => typeof part === "string")) return parts.join("");
  return parts.map((part, i) => createElement(Fragment, { key: i }, part));
}

function fill(message: string, values: Record<string, ReactNode | Wrap>): ReactNode[] {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const found of message.matchAll(/\{(\w+)\}|<(\w+)>(.*?)<\/\2>/gs)) {
    parts.push(message.slice(at, found.index));
    at = found.index + found[0].length;
    const value = values[found[1] ?? found[2]];
    if (typeof value === "function") {
      const inside = fill(found[3], values);
      parts.push(value(inside.every((part) => typeof part === "string") ? inside.join("") : inside.map((part, i) => createElement(Fragment, { key: i }, part))));
    } else if (typeof value === "number") parts.push(Number.isInteger(value) ? String(value) : value.toLocaleString(locale(), { useGrouping: false, maximumFractionDigits: 6 }));
    else if (value === undefined || value === null || typeof value === "boolean") parts.push("");
    else parts.push(value);
  }
  parts.push(message.slice(at));
  return parts.filter((part) => part !== "");
}
