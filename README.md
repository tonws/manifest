# tonws/manifest

Hosted TON Connect manifests. Fill in a form, get a public `tonconnect-manifest.json` URL to pass as `manifestUrl`.

Wallets fetch the manifest and icon from the public internet, so a file served from `localhost` never reaches them. This service hosts both for you while your app runs locally.

Part of [TONWS](https://tonws.com), TON Web Services.

## What it checks

Manifests follow the [TON Connect manifest spec](https://github.com/ton-blockchain/ton-connect/blob/main/spec/manifest.md):

- `url` must be `https://` on a host with a dot (the spec's domain-binding rule), so `localhost` is not allowed even for development. A trailing slash is removed.
- `name` is 1 to 64 characters.
- The icon is a square PNG, 180 to 1024 px, at most 256 KB.
- `termsOfUseUrl` and `privacyPolicyUrl` are optional and must be `https://`.

To make phishing harder, names and domains of wallets and major TON apps are refused (see [`src/reserved.ts`](src/reserved.ts)).

Manifests can't be changed after creation. To change one, create a new one and switch the URL in your app; a new URL also makes wallets drop their cached copy.

## API

### `POST /api/manifests`

`multipart/form-data` with fields `name`, `url`, `icon` (file), and optionally `termsOfUseUrl`, `privacyPolicyUrl`. Limited to 5 requests per minute per IP.

`201`:

```json
{
  "manifest_url": "https://manifest.tonws.com/manifests/k3j9x2mq7a/tonconnect-manifest.json",
  "manifest": {
    "url": "https://myapp.example",
    "name": "My TON App",
    "iconUrl": "https://manifest.tonws.com/manifests/k3j9x2mq7a/icon.png"
  }
}
```

Errors return a status code and `{ "error": "<code>", "message": "<text>" }`. Codes: `invalid_name`, `reserved_name`, `invalid_url`, `reserved_domain`, `invalid_terms_of_use_url`, `invalid_privacy_policy_url`, `invalid_icon`, `icon_too_large`, `request_too_large`, `invalid_body`, `rate_limited`.

### `GET /manifests/<id>/tonconnect-manifest.json` and `GET /manifests/<id>/icon.png`

Served with `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=3600` and an `ETag`, as the spec recommends.

## Development

Needs Node 26 or later.

```bash
npm install
```

```bash
npm run dev
```

The form is at http://localhost:8787. Locally, R2 storage and the rate limiter are simulated by wrangler.

```bash
npm run typecheck && npm test
```

The tests in `test/worker.test.ts` start the Worker in the local Workers runtime, so there's no need to mock storage.

## Deployment

Runs as a Cloudflare Worker with static assets and an R2 bucket, served at `manifest.tonws.com`. The `tonws.com` zone must be in the same Cloudflare account; deploying creates the DNS record and certificate for the subdomain.

1. Create the bucket once: `npx wrangler r2 bucket create tonws-manifests`
2. Deploy: `npm run deploy`

The rate limiter's `namespace_id` in `wrangler.jsonc` only needs to be unique within the account.

## Taking a manifest down

Report abuse through [GitHub issues](https://github.com/tonws/manifest/issues). To remove a manifest:

```bash
npx wrangler r2 object delete tonws-manifests/<id>/tonconnect-manifest.json --remote
```

```bash
npx wrangler r2 object delete tonws-manifests/<id>/icon.png --remote
```

Wallets may keep a cached copy for up to an hour.
