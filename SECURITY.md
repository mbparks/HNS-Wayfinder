# Security policy

## Supported version

The current v0.1.x release line receives security fixes during active development.

## Reporting an issue

Report suspected security problems privately to the project maintainer. Include the HNS Wayfinder version, Chrome version, operating system, exact navigation or resolver behavior, and minimal reproduction steps. Do not include passwords, wallet material, private keys, personal data, or confidential URLs.

## Known trust boundaries

- Public Domain Name System over HTTPS (DoH) resolvers receive queried hostnames.
- Gateway browsing delegates content retrieval and transport security to the gateway.
- A positive Handshake address record is not proof of an authenticated Transport Layer Security (TLS) connection.
- This v0.1 extension does not validate Domain Name System Security Extensions (DNSSEC) or DNS-based Authentication of Named Entities (DANE) locally.

Automatic gateway routing is disabled by default, and namespace collisions are never routed automatically.
