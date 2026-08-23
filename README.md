# Handshake Name System (HNS) Wayfinder

HNS Wayfinder is a Chrome Manifest V3 extension for recognizing and opening websites whose names resolve through Handshake, such as `par.ks`.

The extension provides two deliberately distinct routes:

1. **Native resolution — recommended.** Configure Chrome Secure Domain Name System (DNS) with a Handshake-capable Domain Name System over HTTPS (DoH) resolver. Chrome then keeps the original `par.ks` address and loads it through its normal network stack.
2. **Gateway fallback — compatibility only.** If ordinary DNS fails, Wayfinder checks the name through both Handshake and conventional DNS. A confirmed Handshake-only name gets a warning page with an explicit option to use a gateway. Automatic gateway fallback is available but begins turned off.

## Why the two-path design?

Chrome stable does not provide an extension interface for replacing the browser DNS resolver. The documented `chrome.dns` interface remains exclusive to the Chrome Dev channel. A pure extension therefore cannot provide direct custom-root resolution by itself without either browser-level Secure DNS configuration, a native companion proxy, or a third-party web gateway.

Wayfinder makes that boundary visible. It never presents a gateway as direct or end-to-end private Handshake access.

## Install the unpacked extension

1. Extract `hns-wayfinder-v0.1.0.zip`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose the extracted `hns-wayfinder` folder—the folder containing `manifest.json`.
6. Pin **HNS Wayfinder** from Chrome’s extensions menu if desired.

## Recommended setup: direct Handshake browsing

1. Open `chrome://settings/security`.
2. Find **Use Secure DNS**.
3. Choose a custom provider.
4. Enter:

   ```text
   https://hnsdoh.com/dns-query
   ```

5. Open `http://par.ks/` or another Handshake web address.

The provider is an external recursive resolver. DNS queries sent through it are subject to that provider’s operation and privacy practices.

## Use Wayfinder

- **Toolbar:** open the extension, enter a name or URL, then choose **Visit**, **Check name**, or **Use gateway**.
- **Address bar keyword:** type `hns`, press Tab, enter a name such as `par.ks/about`, and press Enter.
- **Failed navigation:** if a normal DNS lookup fails, Wayfinder checks the full hostname using both roots. It intervenes only when the Handshake resolver returns a web address and the conventional resolver does not.
- **Settings:** configure the gateway domain, enable or disable detection, opt into automatic gateway fallback, clear the short-lived resolver cache, and test a name.

Paths, queries, and fragments are preserved when Wayfinder creates a gateway address. Custom network ports are intentionally unsupported in gateway mode.

## Security model

Wayfinder takes four precautions:

- It compares Handshake resolution with conventional DNS rather than assuming every failed name belongs to Handshake.
- It refuses automatic routing when both roots return an address.
- It defaults automatic gateway fallback to off.
- It labels gateway use as a trusted-intermediary route.

### Gateway warning

The default compatibility gateway is `hns.to`. A gateway terminates the connection and fetches the destination on the user’s behalf. It can observe the requested hostname, path, query, response content, and any data submitted through the page. Do not use a gateway page for passwords, cryptocurrency wallets, personal information, private project data, or any sensitive task.

Direct Handshake HTTPS can also require certificate and DNS-based Authentication of Named Entities (DANE) support beyond what a pure Chrome extension can supply. Treat a successful DNS lookup and an authenticated encrypted connection as separate concerns.

## Privacy

HNS Wayfinder contains no telemetry, advertising, analytics, or remote code. See [PRIVACY.md](PRIVACY.md) for the exact local and external data flows.

## Permissions

| Permission | Reason |
| --- | --- |
| `storage` | Save local preferences and temporary navigation context. |
| `tabs` | Read the active address in the popup and navigate a selected tab. |
| `webNavigation` | Detect top-frame DNS navigation failures. |
| `https://hnsdoh.com/*` | Query the Handshake-capable DoH resolver in DNS wire format. |
| `https://cloudflare-dns.com/*` | Compare the same name against conventional DNS in DNS wire format. |

The manifest does not request `<all_urls>`, page-content scripting, browsing-history access, cookies, or web-request interception.

## Development

Requirements: Node.js 20 or newer. No package installation is required.

```bash
npm test
npm run check
```

The test suite covers URL normalization, gateway transforms, DNS message construction and parsing, namespace classification, resolver failure behavior, JavaScript syntax, manifest references, and Content Security Policy (CSP) constraints.

## Project layout

```text
hns-wayfinder/
├── manifest.json
├── service-worker.js
├── lib/
│   ├── core.js
│   ├── dns-wire.js
│   └── resolver.js
├── popup.*
├── options.*
├── onboarding.*
├── interstitial.*
├── assets/
├── tests/
└── scripts/
```

## Roadmap

- **v0.1.x:** field testing, resolver compatibility, and accessibility hardening.
- **v0.2:** user-approved alternate resolver endpoints, resolver health display, exportable diagnostics, and Chrome Web Store packaging.
- **v0.3:** optional native companion for local proxying, locally validated DNS Security Extensions (DNSSEC), and authenticated Handshake Transport Layer Security (TLS) handling.
- **v1.0:** signed cross-platform releases, automated browser qualification, documented namespace-collision policy, and stable settings migration.

## Technical references

- [Handshake project](https://handshake.org/)
- [Handshake developer documentation](https://hsd-dev.org/)
- [Chrome webNavigation interface](https://developer.chrome.com/docs/extensions/reference/api/webNavigation)
- [Chrome dns interface and availability](https://developer.chrome.com/docs/extensions/reference/api/dns)
- [HNSDoH setup](https://welcome.hnsdoh.com/)

## License

MIT License. See [LICENSE](LICENSE).
