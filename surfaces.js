/* Canonical public-surface registry.
 *
 * One entry per surface the site advertises. Navigation, search, and the
 * consistency tests read this file so a product cannot be renamed, re-routed,
 * or re-labelled in one place and left stale in another.
 *
 * `scope` is deliberate:
 *   portfolio - the five commercial surfaces shown on /commercial and /docs
 *   runtime   - a commissioned service the status probe checks
 *   tooling   - operator scaffolding with no public runtime
 *
 * `search` is optional. BOS keeps its page-level entry in search.js because it
 * is a destination, not a product surface.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  if (root) root.CX_SURFACES = data;
})(typeof window !== "undefined" ? window : null, function () {
  return {
    schemaVersion: 1,
    surfaces: [
      {
        key: "gateway",
        aliases: ["Conxian Gateway", "Gateway"],
        name: "Managed gateway",
        shortName: "Gateway",
        route: "/docs#gateway",
        page: "/docs",
        menu: "products",
        scope: "portfolio",
        maturity: "Beta/pilot-first",
        summary: "ISO 20022 message translation middleware bridging Bitcoin and Stacks with legacy banking formats, with rate limiting, API-key auth, and audit logging.",
        navBlurb: "ISO 20022 settlement and compliance middleware",
        proof: "https://github.com/Conxian/conxian-gateway",
        search: {
          title: "Gateway — Fusion & Sentinel",
          desc: "High-throughput API middleware, unified JWT/Enclave authentication (Fusion), and secret filtering (Sentinel).",
          url: "docs/index.html#gateway",
          keywords: "gateway fusion sentinel authentication jwt enclave secret filtering middleware api iso 20022 xml json translation rate limit"
        }
      },
      {
        key: "sdk",
        aliases: ["Conxius Enclave SDK", "SDK"],
        name: "Conxius Enclave SDK",
        shortName: "Enclave SDK",
        route: "/sdk#integration-scope",
        page: "/sdk",
        menu: "products",
        scope: "portfolio",
        maturity: "Beta/conditional",
        summary: "Cross-platform Rust/WASM builder surface for enclave, key-management, and signing boundaries. Hardware-provider enablement is a qualification target, not currently production-supported signing.",
        navBlurb: "Cross-platform hardware signing and attestation",
        proof: "https://github.com/Conxian/conxius-enclave-sdk",
        search: {
          title: "SDK — Conxius Enclave SDK",
          desc: "Beta/conditional open-source builder surface for cross-platform enclave and key-management boundaries, secure signing, and attestation interfaces.",
          url: "sdk/index.html",
          keywords: "sdk conxius enclave cross-platform keystore key management secure signing attestation trust reporting beta conditional open-source mit strongbox android tee kms offline signing"
        }
      },
      {
        key: "wallet",
        aliases: ["Conxius Wallet", "Wallet"],
        name: "Conxius Wallet",
        shortName: "Wallet",
        route: "/enterprise#capabilities",
        page: "/enterprise",
        menu: "products",
        scope: "portfolio",
        maturity: "Stable reference client",
        summary: "Non-custodial Bitcoin and Stacks reference client; keys and signing stay on your device.",
        navBlurb: "Non-custodial Bitcoin and Stacks client",
        proof: "https://github.com/Conxian/conxius-wallet",
        search: {
          title: "Conxius Wallet — Non-custodial client",
          desc: "Non-custodial Bitcoin and Stacks reference client; keys and signing stay on your device.",
          url: "enterprise/index.html#capabilities",
          keywords: "wallet conxius non-custodial bitcoin stacks reference client keys signing device custody"
        }
      },
      {
        key: "core",
        aliases: ["lib-conxian-core", "Core"],
        name: "Core library",
        shortName: "Core",
        route: "/docs#core",
        page: "/docs",
        menu: "products",
        scope: "portfolio",
        maturity: "Live shared foundation",
        summary: "Bitcoin cryptographic primitives, BitVM proof verification, and Taproot tooling.",
        navBlurb: "Bitcoin cryptographic and proof primitives",
        proof: "https://github.com/Conxian/lib-conxian-core",
        search: {
          title: "Corelibs — Cryptographic Primitives",
          desc: "Shared cryptographic primitives, security specifications, and core protocol libraries (lib-conxian-core).",
          url: "docs/index.html#core",
          keywords: "corelibs lib-conxian-core cryptographic primitives cryptography security specifications rust"
        }
      },
      {
        key: "nexus",
        aliases: ["Conxian Nexus", "Nexus"],
        name: "Nexus node",
        shortName: "Nexus",
        route: "/research#domains",
        page: "/research",
        menu: "products",
        scope: "runtime",
        maturity: "Commissioned runtime",
        summary: "State-observation and proof interface with REST and gRPC endpoints; SP1/RISC Zero remain research directions.",
        navBlurb: "Multi-chain state verification node",
        proof: "https://github.com/Conxian/conxian-nexus",
        search: {
          title: "Conxian Nexus — Proof & Price Oracle",
          desc: "Decentralized proof & price oracle, real-time verification, compliance monitoring, and cross-chain state proof layer.",
          url: "research/index.html#domains",
          keywords: "nexus proof & price oracle decentralized oracle verification compliance state proofs proof layer zkvm sp1 risc zero zero-token"
        }
      },
      {
        key: "market",
        aliases: ["conxian_market", "Market"],
        name: "Market SDK",
        shortName: "Market",
        route: "/commercial#market",
        page: "/commercial",
        menu: "products",
        scope: "portfolio",
        maturity: "In development",
        summary: "Settlement and fee-model SDK under active development; liquidity routing, order matching, and metered billing are not yet live.",
        navBlurb: "Settlement and fee-model SDK",
        proof: "https://github.com/Conxian/conxian_market",
        search: {
          title: "Conxian Market — Settlement & Fee-Model SDK",
          desc: "Settlement and fee-model SDK under development: sovereign asset exchange and liquidity-pool state management specifications. Execution and settlement paths are not yet live.",
          url: "commercial/index.html#market",
          keywords: "market settlement fee model sdk conxian_market sovereign asset exchange liquidity pool specification in development not live"
        }
      },
      {
        key: "platform",
        aliases: ["Conxius Platform", "Platform"],
        name: "Conxius Platform",
        shortName: "Platform",
        route: "/operators#platform",
        page: "/operators",
        menu: "products",
        scope: "tooling",
        maturity: "Tooling",
        summary: "Deployment, control-plane, and operator scaffolding. No public runtime endpoint to probe.",
        navBlurb: "Deployment and container orchestration",
        proof: "https://github.com/Conxian/conxius-platform",
        search: {
          title: "Conxius Platform — Operator tooling",
          desc: "Deployment, control-plane, and operator scaffolding. No public runtime endpoint to probe.",
          url: "operators/index.html#platform",
          keywords: "platform conxius operator deployment control plane scaffolding tooling"
        }
      },
      {
        key: "bos",
        aliases: ["Business Operating System", "BOS"],
        name: "Business Operating System (BOS)",
        shortName: "BOS",
        route: "/bos",
        page: "/bos",
        menu: "company",
        scope: "runtime",
        maturity: "Commissioned runtime",
        summary: "Public-safe operating model, knowledge graph, and framework governing the Conxian ecosystem.",
        navBlurb: "Public-safe operating model",
        proof: null,
        search: null
      }
    ]
  };
});
