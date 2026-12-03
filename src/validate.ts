import { readPngSize } from "./png";
import { RESERVED_DOMAINS, RESERVED_EXACT_NAMES, RESERVED_NAMES } from "./reserved";

export const MAX_NAME_LENGTH = 64;
export const MAX_ICON_BYTES = 256 * 1024;
export const MIN_ICON_SIZE = 180;
export const MAX_ICON_SIZE = 1024;
const MAX_URL_LENGTH = 2048;

// Common Cyrillic and Greek look-alikes plus digit substitutions, so that
// "Tоnkeeper" (Cyrillic о) or "T0nkeeper" still hit the reserved list.
const HOMOGLYPHS: Record<string, string> = {
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x",
  α: "a", ε: "e", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u",
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t",
};

export interface ManifestFields {
  url: string;
  name: string;
  termsOfUseUrl?: string;
  privacyPolicyUrl?: string;
}

export interface ManifestInput {
  url: string;
  name: string;
  termsOfUseUrl: string;
  privacyPolicyUrl: string;
}

export interface ValidationError {
  error: string;
  message: string;
}

export type Validated<T> = { ok: true; value: T } | ({ ok: false } & ValidationError);

function fail(error: string, message: string): { ok: false } & ValidationError {
  return { ok: false, error, message };
}

export function validateFields(input: ManifestInput): Validated<ManifestFields> {
  const name = input.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    return fail("invalid_name", `name must be 1 to ${MAX_NAME_LENGTH} characters`);
  }
  if (isReservedName(name)) {
    return fail("reserved_name", `"${name}" is reserved for an existing wallet or app`);
  }

  const url = parsePublicUrl(input.url);
  if (!url) {
    return fail("invalid_url", "url must be an https URL on a public domain, for example https://example.com");
  }
  if (isReservedDomain(url.hostname)) {
    return fail("reserved_domain", `${url.hostname} belongs to an existing wallet or app`);
  }

  const fields: ManifestFields = { url: stripTrailingSlash(url.href), name };

  if (input.termsOfUseUrl.trim()) {
    const terms = parsePublicUrl(input.termsOfUseUrl);
    if (!terms) return fail("invalid_terms_of_use_url", "termsOfUseUrl must be an https URL on a public domain");
    fields.termsOfUseUrl = terms.href;
  }
  if (input.privacyPolicyUrl.trim()) {
    const privacy = parsePublicUrl(input.privacyPolicyUrl);
    if (!privacy) return fail("invalid_privacy_policy_url", "privacyPolicyUrl must be an https URL on a public domain");
    fields.privacyPolicyUrl = privacy.href;
  }

  return { ok: true, value: fields };
}

export function validateIcon(bytes: Uint8Array): Validated<Uint8Array> {
  if (bytes.length > MAX_ICON_BYTES) {
    return fail("icon_too_large", `icon must be at most ${MAX_ICON_BYTES / 1024} KB`);
  }
  const size = readPngSize(bytes);
  if (!size) {
    return fail("invalid_icon", "icon must be a PNG file");
  }
  if (size.width !== size.height) {
    return fail("invalid_icon", `icon must be square, got ${size.width}x${size.height}`);
  }
  if (size.width < MIN_ICON_SIZE || size.width > MAX_ICON_SIZE) {
    return fail("invalid_icon", `icon must be between ${MIN_ICON_SIZE} and ${MAX_ICON_SIZE} px, got ${size.width}px`);
  }
  return { ok: true, value: bytes };
}

// TON Connect requires https, and its domain-binding rules require a dot with
// characters on both sides: dotless names like "tonkeeper" are reserved for
// native wallet integrations, and this also rules out localhost.
function parsePublicUrl(raw: string): URL | null {
  const value = raw.trim();
  if (value.length > MAX_URL_LENGTH || !URL.canParse(value)) return null;

  const url = new URL(value);
  if (url.protocol !== "https:") return null;
  const labels = url.hostname.split(".");
  if (labels.length < 2 || labels.some((label) => label === "")) return null;
  return url;
}

// The spec says the app url should not end with a slash, but URL.href adds one
// to a bare origin.
function stripTrailingSlash(href: string): string {
  return href.endsWith("/") ? href.slice(0, -1) : href;
}

function normalizeWord(word: string): string {
  const folded = word.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return [...folded].map((char) => HOMOGLYPHS[char] ?? char).join("").replace(/[^a-z]/g, "");
}

// A plain substring check misfires because many English words end in "ton":
// "Washington Hub" contains "tonhub". Splitting at camelCase boundaries keeps
// "MyTonkeeper" caught once matching is limited to word starts.
function isReservedName(name: string): boolean {
  const words = name
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .map(normalizeWord)
    .filter(Boolean);
  if (RESERVED_EXACT_NAMES.includes(words.join(""))) return true;

  return words.some((_, i) => {
    const rest = words.slice(i).join("");
    return RESERVED_NAMES.some((reserved) => rest.startsWith(reserved));
  });
}

function isReservedDomain(hostname: string): boolean {
  return RESERVED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}
