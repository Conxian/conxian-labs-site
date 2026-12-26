/**
 * Conxian Labs — Client-Side Search
 * Functional search across all site pages via homepage and sub-page search inputs.
 */
(function() {
  var PAGE_ENTRIES = [
    { title: 'Home', desc: 'Proof-first software stack for the Conxian ecosystem: Market, Gateway, Wallet, Conxius Enclave SDK, and Core, with public portfolio and operator context.', url: 'index.html', keywords: 'market conxian_market gateway wallet sdk conxius enclave sdk core core primitives software stack portfolio ecosystem directory builder operator conxian.org baap' },
    { title: 'Business Operating System (BOS)', desc: 'Public-safe operating model, knowledge graph, and framework governing the Conxian ecosystem.', url: 'bos/index.html', keywords: 'bos business operating system public-safe operating model knowledge graph framework governance research cycle ecosystem inventory gap mapping evidence' },
    { title: 'Docs — Documentation', desc: 'Technical documentation for the Conxian ecosystem. Integration guides, API references, and architectural overviews for Market, Gateway, Wallet, SDK, and Core.', url: 'docs/index.html', keywords: 'documentation docs api reference integration guide architecture market conxian_market conxian conxian.org' },
    { title: 'Quickstart — Public API', desc: 'Send your first unauthenticated request to the Conxian Labs status, services, site-map, health, and managed-tier endpoints.', url: 'docs/index.html#quickstart', keywords: 'quickstart first request curl api status services site map health endpoint discovery read only' },
    { title: 'Install — SDK and Core', desc: 'Verified crates.io install commands for conxius-enclave-sdk 2.1.0 and lib-conxian-core 0.3.3.', url: 'docs/index.html#libraries', keywords: 'install cargo add crates.io sdk core library rust dependency' },
    { title: 'Pricing & Packaging', desc: 'Commercial packaging guidance for the free MIT SDK, Gateway sandbox and pilot paths, non-custodial Wallet integrations, and scoped enterprise engagements.', url: 'pricing/index.html', keywords: 'pricing packaging plans gateway wallet sdk sandbox pilot x402 lightning invoice stripe white-label white label onboarding metered hosted managed local self-hosted enterprise contract non-custodial custody payment' },
    { title: 'Commercial Brief', desc: 'Executive buyer brief for Market, Gateway, Wallet, Conxius Enclave SDK, and Core, with current readiness boundaries, evaluation paths, and proof links.', url: 'commercial/index.html', keywords: 'commercial buyer executive brief market conxian_market gateway wallet sdk conxius enclave core readiness maturity boundaries evaluate proof evidence pilot enterprise verified delivery independent verification proof pack reproducible' },
    { title: 'Verified delivery', desc: 'How a commercial claim becomes reproducible evidence: a falsifiable claim, an independent rerun, and a commercial proof pack with at least three independent verifications per module.', url: 'commercial/index.html#verified-delivery', keywords: 'verified delivery verification independent verifier proof pack reproducible evidence challenge window audit partner acceptance' },
    { title: 'Verification notes', desc: 'How the site records reproducible evidence: claim, artefact, command, expected/observed result, independent rerun, challenge window, and commercial proof pack.', url: 'docs/index.html#verification', keywords: 'verification notes reproducible evidence independent rerun challenge window commercial proof pack' },
    { title: 'Scoped Pilot Brief', desc: 'Bounded pilot narrative with scope, customer inputs, measurable success criteria, evidence checkpoints, non-goals, stages, and exit paths.', url: 'commercial/pilot/index.html', keywords: 'pilot scoped pilot buyer customer inputs success criteria evidence checkpoints stages duration bounded non-goals exit paths market gateway wallet sdk core' },
    { title: 'Partners', desc: 'Ecosystem partners, integrations, and collaborative initiatives within the Conxian network.', url: 'partners/index.html', keywords: 'partners integrations collaboration ecosystem network' },
    { title: 'Operators', desc: 'Node operators, validators, and infrastructure providers powering the Conxian network.', url: 'operators/index.html', keywords: 'operators nodes validators infrastructure providers network' },
    { title: 'Enterprise', desc: 'Deployment discovery, governance, and scoped support for Market, Gateway, Wallet, Conxius Enclave SDK, and Core.', url: 'enterprise/index.html', keywords: 'enterprise institutional sovereign deployment solutions business regulated market conxian_market' },
    { title: 'Research', desc: 'Protocol research surfaces: active research domains, evidence tiers, managed-tier enablement and end-to-end model, supply-chain security posture, custody and key threat models, open problems, and governance standards.', url: 'research/index.html', keywords: 'research papers cxip cxip-1317 proposal baap business-as-a-platform conxian.org governance hub zse zero secret egress iso 20022 cryptography analysis market protocol liquidity risk database topologies academic governance zero-token zkvm sp1 risc zero strongbox evidence tiers proposed implemented verified supply chain sbom rustsec cve threat model custody keys replay attestation open problems roadmap managed tier enablement end-to-end checkout provisioning merchant of record subscription unavailable fail closed pricing reference-only activation gate entitlement webhook idempotent key lightning x402' },
    { title: 'Changelog — Conxian Labs', desc: 'Dated public record of site changes, each linked to the commit or pull request that proves it.', url: 'changelog/index.html', keywords: 'changelog changes releases history commits pull requests proof recent updates' },
    { title: 'Terms of Service', desc: 'Legal terms governing use of Conxian Labs services, SDK, and infrastructure.', url: 'terms/index.html', keywords: 'terms legal service agreement conditions' },
    { title: 'Privacy Policy', desc: 'How Conxian Labs handles data. No third-party trackers, no surveillance infrastructure.', url: 'privacy/index.html', keywords: 'privacy policy data protection no tracking' },
    { title: 'About — Conxian Labs', desc: 'Team, mission, and institutional background. Ecosystem portfolio overview and contact information.', url: 'about/index.html', keywords: 'about team mission contact institutional portfolio' },
    { title: 'Security — Conxian Labs', desc: 'Security architecture, coordinated vulnerability disclosure, and the audit-readiness posture (external review not yet complete).', url: 'security/index.html', keywords: 'security audit audit-readiness disclosure vulnerability HSM non-custodial supply chain provenance sbom rfp responsible disclosure' },
    { title: 'Status — Conxian Labs', desc: 'Live reachability of the probed Conxian service runtimes — BOS, Gateway, and Nexus — with libraries catalogued separately. Probed in real time.', url: 'status/index.html', keywords: 'status uptime health reachability operational outage gateway nexus bos live probe runtime' },
    { title: 'Get Started — Conxian Labs', desc: 'Request a managed gateway: choose a reference tier and the team scopes access. Lightning is a pilot when its backend is connected; card checkout is registered and awaiting verification. Request a console account to manage and cancel.', url: 'get-started/index.html', keywords: 'get started self serve self-serve signup sign up buy subscribe lightning invoice pay claim api key managed gateway provision account plan console free trial' },
    { title: 'Create a free sandbox — Conxian Labs', desc: 'Self-serve sign-up: pick a sandbox name and get a free API key to call the gateway. No card, no waiting on an email. Where the deployment enables it; otherwise request access.', url: 'get-started/signup/index.html', keywords: 'signup sign up create account free sandbox trial api key self-serve onboarding tenant gateway no card register' },
    { title: 'Console — Conxian Labs', desc: 'Provision a managed gateway on request and look up an existing subscription. Card checkout is registered and awaiting verification; Lightning is a pilot when its backend is connected. Request a full account for keys, usage, billing, and cancellation.', url: 'console/index.html', keywords: 'console dashboard provision create cancel billing keys usage api keys manage services self serve subscribe lightning card paystack hosted checkout claim status' },
    { title: 'Account — Conxian Labs', desc: 'Optional sign-in with Google or Microsoft for teams that provision multiple endpoints. No password is stored by Conxian Labs.', url: 'account/index.html', keywords: 'account sign in login sso google microsoft oidc team identity' }
  ];

  function surfaceEntries() {
    var registry = (typeof window !== "undefined" && window.CX_SURFACES) || null;
    if (!registry || !registry.surfaces) return [];
    return registry.surfaces
      .filter(function (surface) { return surface.search; })
      .map(function (surface) {
        return {
          title: surface.search.title,
          desc: surface.search.desc,
          url: surface.search.url,
          keywords: surface.search.keywords
        };
      });
  }

  var PAGES = surfaceEntries().concat(PAGE_ENTRIES);

  function normalize(s) { return s.toLowerCase().replace(/[^a-z0-9\s-]/g, ''); }

  function getBaseUrl() {
      var scripts = document.getElementsByTagName('script');
      for (var i = 0; i < scripts.length; i++) {
          if (scripts[i].src.indexOf('search.js') !== -1) {
              return scripts[i].src.replace('search.js', '');
          }
      }
      return '/';
  }

  function searchFn(query) {
    var q = normalize(query);
    if (q.length < 2) return [];
    return PAGES.filter(function(p) {
      return normalize(p.title).indexOf(q) !== -1 ||
             normalize(p.desc).indexOf(q) !== -1 ||
             normalize(p.keywords).indexOf(q) !== -1;
    });
  }

  function createDropdown(wrapper) {
    // Check if one already exists in the wrapper
    var dd = wrapper.querySelector('.search-results');
    if (!dd) {
      dd = document.createElement('div');
      dd.className = 'search-results';
      wrapper.appendChild(dd);
    }
    if (dd.tagName.toLowerCase() !== 'section') {
      dd.setAttribute('role', 'region');
    }
    dd.setAttribute('aria-label', 'Search results');
    dd.setAttribute('aria-live', 'polite');
    return dd;
  }

  function renderResult(page, baseUrl) {
    var a = document.createElement('a');
    a.href = baseUrl + page.url;
    a.className = 'search-result';
    var title = document.createElement('div');
    title.className = 'title';
    title.textContent = page.title;
    var desc = document.createElement('div');
    desc.className = 'desc';
    desc.textContent = page.desc;
    a.appendChild(title);
    a.appendChild(desc);
    return a;
  }

  function setupSearch(input) {
    if (!input || input.dataset.searchBound === '1') return;
    input.dataset.searchBound = '1';
    if (!input) return;
    var wrapper = input.closest('.cx-search-wrap') || input.closest('.relative') || input.parentElement;

    var baseUrl = getBaseUrl();
    var dd = createDropdown(wrapper);

    var selectedIndex = -1;
    var currentResults = [];

    function showResults(results) {
      dd.innerHTML = '';
      if (results.length === 0) { dd.classList.remove('visible'); return; }
      results.forEach(function(p) {
        var el = renderResult(p, baseUrl);
        el.addEventListener('click', function() { dd.classList.remove('visible'); });
        dd.appendChild(el);
      });
      dd.classList.add('visible');
      currentResults = results;
      selectedIndex = -1;
    }

    input.addEventListener('input', function() {
      showResults(searchFn(input.value));
    });

    input.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') { dd.classList.remove('visible'); input.blur(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); selectedIndex = Math.min(selectedIndex + 1, currentResults.length - 1); updateSelection(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); selectedIndex = Math.max(selectedIndex - 1, -1); updateSelection(); return; }
      if (e.key === 'Enter' && selectedIndex >= 0 && currentResults[selectedIndex]) {
        e.preventDefault();
        window.location.href = baseUrl + currentResults[selectedIndex].url;
      }
    });

    function updateSelection() {
      var items = dd.children;
      for (var i = 0; i < items.length; i++) {
        items[i].classList.toggle('active', i === selectedIndex);
      }
      if (selectedIndex >= 0 && items[selectedIndex]) {
        items[selectedIndex].scrollIntoView({ block: 'nearest' });
      }
    }

    input.addEventListener('blur', function() {
      setTimeout(function() { dd.classList.remove('visible'); }, 200);
    });

    input.addEventListener('focus', function() {
      if (input.value.length >= 2) showResults(searchFn(input.value));
    });
  }

  function init() {
    // Homepage search
    var homeInput = document.querySelector('input[placeholder*="Search documentation"]');
    setupSearch(homeInput);
    // Sub-page searches
    var subInputs = document.querySelectorAll('.subpage-search-input');
    subInputs.forEach(function(input) { setupSearch(input); });
  }

  window.Search = { init: init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
