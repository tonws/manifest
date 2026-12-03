import { MAX_ICON_BYTES, validateFields, validateIcon } from "./validate";

const ID_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const ID_LENGTH = 10;
const FILE_PATH = /^\/manifests\/([a-z2-9]{10})\/(tonconnect-manifest\.json|icon\.png)$/;
const MANIFEST_FILE = "tonconnect-manifest.json";
const ICON_FILE = "icon.png";
const MAX_REQUEST_BYTES = MAX_ICON_BYTES + 16 * 1024;

// Matches the default the TON Connect spec recommends. Manifests never change
// after creation, but a short max-age keeps takedowns effective within an hour.
const CACHE_CONTROL = "public, max-age=3600";

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/manifests") {
      if (request.method !== "POST") return errorResponse(405, "method_not_allowed");
      return createManifest(request, env);
    }

    const match = FILE_PATH.exec(pathname);
    if (match && request.method === "GET") {
      return serveFile(request, env, `${match[1]}/${match[2]}`);
    }

    return errorResponse(404, "not_found");
  },
} satisfies ExportedHandler<Env>;

async function createManifest(request: Request, env: Env): Promise<Response> {
  // Cloudflare sets CF-Connecting-IP itself, so clients cannot spoof the key.
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await env.CREATE_LIMITER.limit({ key: ip });
  if (!success) return errorResponse(429, "rate_limited", "too many manifests created, try again in a minute");

  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_REQUEST_BYTES) {
    return errorResponse(413, "request_too_large", `icon must be at most ${MAX_ICON_BYTES / 1024} KB`);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, "invalid_body", "expected multipart/form-data");
  }

  const fields = validateFields({
    name: formText(form, "name"),
    url: formText(form, "url"),
    termsOfUseUrl: formText(form, "termsOfUseUrl"),
    privacyPolicyUrl: formText(form, "privacyPolicyUrl"),
  });
  if (!fields.ok) return errorResponse(400, fields.error, fields.message);

  const iconFile = form.get("icon");
  if (!(iconFile instanceof File)) return errorResponse(400, "invalid_icon", "icon file is required");
  const icon = validateIcon(new Uint8Array(await iconFile.arrayBuffer()));
  if (!icon.ok) return errorResponse(400, icon.error, icon.message);

  const id = generateId();
  const baseUrl = `${new URL(request.url).origin}/manifests/${id}`;
  const manifest = { ...fields.value, iconUrl: `${baseUrl}/${ICON_FILE}` };

  // Icon first: a manifest must never be reachable while its icon is missing.
  await env.BUCKET.put(`${id}/${ICON_FILE}`, icon.value, {
    httpMetadata: { contentType: "image/png" },
  });
  await env.BUCKET.put(`${id}/${MANIFEST_FILE}`, JSON.stringify(manifest, null, 2), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  return Response.json({ manifest_url: `${baseUrl}/${MANIFEST_FILE}`, manifest }, { status: 201 });
}

async function serveFile(request: Request, env: Env, key: string): Promise<Response> {
  const object = await env.BUCKET.get(key);
  if (!object) return errorResponse(404, "not_found");

  const headers = new Headers({
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": CACHE_CONTROL,
    ETag: object.httpEtag,
  });
  object.writeHttpMetadata(headers);

  if (matchesEtag(request.headers.get("If-None-Match"), object.httpEtag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(object.body, { headers });
}

// Compared here rather than through R2's onlyIf option, which throws on a
// malformed If-None-Match value and would turn a bad client header into a 500.
function matchesEtag(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(",").some((tag) => {
    const value = tag.trim();
    return value === "*" || value.replace(/^W\//, "") === etag;
  });
}

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function generateId(): string {
  // 256 is a multiple of the 32-character alphabet, so the modulo is unbiased.
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
  return Array.from(bytes, (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join("");
}

function errorResponse(status: number, error: string, message?: string): Response {
  return Response.json(message ? { error, message } : { error }, { status });
}
