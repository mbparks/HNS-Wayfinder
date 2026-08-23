# Privacy statement

Handshake Name System (HNS) Wayfinder v0.1.0 contains no telemetry, analytics, advertising, tracking pixels, remote code, or user accounts.

## Information stored locally

The extension stores these preferences in Chrome extension-local storage:

- whether Handshake detection is enabled;
- whether automatic gateway fallback is enabled;
- the selected gateway hostname; and
- the resolver timeout.

When a failed navigation is confirmed as Handshake-only, the original address and resolver classification are stored in Chrome session storage so the safety screen can offer the correct next action. That record expires from Wayfinder logic after 15 minutes and is removed when the tab closes. Resolver classifications are held only in service-worker memory for up to five minutes.

Wayfinder does not build or retain a browsing-history database.

## External requests

To distinguish a Handshake-only name from a conventional DNS name, Wayfinder sends A and AAAA record queries for the failed or manually checked hostname to:

- `https://hnsdoh.com/dns-query` for Handshake-capable Domain Name System over HTTPS (DoH) resolution; and
- `https://cloudflare-dns.com/dns-query` for conventional DoH comparison.

Those operators receive the queried hostname and ordinary network metadata such as the requester’s Internet Protocol (IP) address. Their own privacy and operating policies apply.

If the user explicitly chooses gateway access—or enables automatic fallback—the browser navigates to the configured gateway hostname. The gateway can see and potentially modify the requested page and data sent through it. Gateway use is not end-to-end private and should not be used for sensitive activity.

## Page access

The extension does not inject scripts into websites, read page contents, access cookies, intercept web requests, or request blanket access to all URLs. It observes top-level navigation status only to recognize DNS resolution failures.
