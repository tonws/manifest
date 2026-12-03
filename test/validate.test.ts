import { describe, expect, test } from "vitest";

import { validateFields, validateIcon } from "../src/validate";
import { pngHeader } from "./png-fixture";

const valid = {
  name: "My TON App",
  url: "https://myapp.example",
  termsOfUseUrl: "",
  privacyPolicyUrl: "",
};

describe("validateFields", () => {
  test("accepts a minimal manifest and drops the trailing slash from url", () => {
    expect(validateFields({ ...valid, url: "https://myapp.example/" })).toEqual({
      ok: true,
      value: { name: "My TON App", url: "https://myapp.example" },
    });
  });

  test("keeps optional links when given", () => {
    const result = validateFields({ ...valid, termsOfUseUrl: "https://myapp.example/terms" });

    expect(result).toMatchObject({ ok: true, value: { termsOfUseUrl: "https://myapp.example/terms" } });
  });

  test.each([
    ["http URL", "http://myapp.example"],
    ["localhost", "https://localhost:5173"],
    ["dotless host", "https://tonkeeper"],
    ["empty label", "https://myapp..example"],
    ["not a URL", "myapp.example"],
  ])("rejects %s as app url", (_, url) => {
    expect(validateFields({ ...valid, url })).toMatchObject({ ok: false, error: "invalid_url" });
  });

  test.each([
    "Tonkeeper",
    "Tonkeeper Login",
    "Ton Keeper",
    "MyTonkeeper",
    "T0nkeeper",
    "Tоnkeeper",
    "STON.fi",
    "Fragment",
    "Wallet",
  ])("rejects reserved name %s", (name) => {
    expect(validateFields({ ...valid, name })).toMatchObject({ ok: false, error: "reserved_name" });
  });

  test.each(["Washington Hub", "Boston Fitness", "Fragmented Art", "Wallet Tracker"])(
    "allows ordinary name %s",
    (name) => {
      expect(validateFields({ ...valid, name })).toMatchObject({ ok: true });
    },
  );

  test.each(["https://tonkeeper.com", "https://app.tonkeeper.com"])("rejects reserved domain %s", (url) => {
    expect(validateFields({ ...valid, url })).toMatchObject({ ok: false, error: "reserved_domain" });
  });

  test("allows a domain that only ends with a reserved name", () => {
    expect(validateFields({ ...valid, url: "https://nottonkeeper.com" })).toMatchObject({ ok: true });
  });
});

describe("validateIcon", () => {
  test("accepts a 180x180 PNG", () => {
    expect(validateIcon(pngHeader(180, 180))).toMatchObject({ ok: true });
  });

  test("rejects an SVG", () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"/>');

    expect(validateIcon(svg)).toMatchObject({ ok: false, error: "invalid_icon", message: "icon must be a PNG file" });
  });

  test("rejects a non-square PNG", () => {
    expect(validateIcon(pngHeader(180, 200))).toMatchObject({ ok: false, message: "icon must be square, got 180x200" });
  });

  test.each([64, 2048])("rejects a %ipx PNG", (size) => {
    expect(validateIcon(pngHeader(size, size))).toMatchObject({ ok: false, error: "invalid_icon" });
  });

  test("rejects an icon over the size limit", () => {
    const oversized = new Uint8Array(300 * 1024);
    oversized.set(pngHeader(180, 180));

    expect(validateIcon(oversized)).toMatchObject({ ok: false, error: "icon_too_large" });
  });
});
