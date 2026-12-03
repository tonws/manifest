import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { unstable_startWorker } from "wrangler";

import { pngHeader } from "./png-fixture";

type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;

let worker: Worker;
let baseUrl: URL;

beforeAll(async () => {
  // Without inferOriginFromRoutes: false, the local runtime rewrites request.url
  // to the production custom domain, and these tests would fetch from it.
  worker = await unstable_startWorker({
    config: "wrangler.jsonc",
    dev: { persist: false, server: { port: 0 }, inspector: false, inferOriginFromRoutes: false },
  });
  baseUrl = await worker.url;
}, 60_000);

afterAll(async () => {
  await worker?.dispose();
});

function manifestForm(fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("name", "My TON App");
  form.set("url", "https://myapp.example");
  form.set("icon", new Blob([pngHeader(180, 180)], { type: "image/png" }), "icon.png");
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

async function createManifest(fields?: Record<string, string>) {
  return fetch(new URL("/api/manifests", baseUrl), { method: "POST", body: manifestForm(fields) });
}

interface CreatedManifest {
  manifest_url: string;
  manifest: { iconUrl: string };
}

// Creation is rate limited to 5 per minute, so the read-only tests share one
// manifest instead of each spending part of that budget.
describe("serving a created manifest", () => {
  let created: CreatedManifest;

  beforeAll(async () => {
    const response = await createManifest();
    expect(response.status).toBe(201);
    created = (await response.json()) as CreatedManifest;
  });

  test("manifest URLs point at the server that created them", () => {
    expect(new URL(created.manifest_url).origin).toBe(baseUrl.origin);
  });

  test("the manifest is JSON that wallets can read from any origin", async () => {
    const response = await fetch(created.manifest_url);

    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(await response.json()).toEqual({
      name: "My TON App",
      url: "https://myapp.example",
      iconUrl: created.manifest.iconUrl,
    });
  });

  test("the uploaded icon is served back unchanged", async () => {
    const response = await fetch(created.manifest.iconUrl);

    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pngHeader(180, 180));
  });

  test("a wallet revalidating with the ETag gets 304", async () => {
    const first = await fetch(created.manifest_url);
    await first.arrayBuffer();

    const second = await fetch(created.manifest_url, { headers: { "If-None-Match": first.headers.get("ETag")! } });

    expect(second.status).toBe(304);
  });

  test("a malformed If-None-Match header is ignored instead of failing the request", async () => {
    const response = await fetch(created.manifest_url, { headers: { "If-None-Match": "null" } });

    expect(response.status).toBe(200);
  });
});

describe("manifest requests", () => {
  test("a reserved name is rejected with a stable error code", async () => {
    const response = await createManifest({ name: "Tonkeeper" });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "reserved_name" });
  });

  test("an unknown manifest id is 404", async () => {
    const response = await fetch(new URL("/manifests/abcdefghij/tonconnect-manifest.json", baseUrl));

    expect(response.status).toBe(404);
  });
});
