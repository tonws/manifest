// A manifest named or linked like a known wallet lets anyone serve a convincing
// fake connect prompt from a tonws URL.
//
// Entries must be lowercase letters only. Names are folded before comparison,
// so an entry with a space, capital or accent would never match.
export const RESERVED_NAMES = [
  "tonkeeper",
  "tonhub",
  "mytonwallet",
  "tonspace",
  "telegramwallet",
  "openmask",
  "bitget",
  "okxwallet",
  "binance",
  "bybit",
  "safepal",
  "trustwallet",
  "getgems",
  "stonfi",
  "dedust",
  "tonfoundation",
  "tonws",
];

// These are also everyday words, so matching them inside a longer name would
// block legitimate apps like "Fragmented Art".
export const RESERVED_EXACT_NAMES = ["fragment", "wallet", "telegram", "ton", "toncoin"];

export const RESERVED_DOMAINS = [
  "tonkeeper.com",
  "tonhub.com",
  "mytonwallet.io",
  "wallet.tg",
  "telegram.org",
  "fragment.com",
  "getgems.io",
  "ston.fi",
  "dedust.io",
  "ton.org",
  "tonws.com",
];
