/* Shared self-serve onboarding client.
 *
 * One implementation of the Lightning invoice -> verify -> lookup flow, used by
 * /console, /get-started and /pricing. Page scripts only wire their own DOM and
 * plan selectors; the network contract lives here so it cannot drift page to page.
 */
(function (global) {
  "use strict";

  function setState(el, state, text) {
    if (!el) return;
    el.className = "cx-form-status" + (state === "ok" ? " cx-status-ok" : state === "warn" ? " cx-status-warn" : state === "error" ? " cx-status-err" : "");
    el.textContent = text;
  }

  function setDataState(el, state, text) {
    if (!el) return;
    el.dataset.state = state || "";
    el.textContent = text;
  }

  function validEmail(value) {
    var addr = (value || "").trim();
    return addr && addr.indexOf("@") >= 0 ? addr : null;
  }

  function postJson(url, payload) {
    return fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, status: r.status, body: d }; });
    });
  }

  function getJson(url) {
    return fetch(url).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, status: r.status, body: d }; });
    });
  }

  function renderInvoice(o) {
    if (o.invoiceBox) o.invoiceBox.hidden = false;
    if (o.qr) {
      try {
        var code = qrcode(0, "M");
        code.addData(o.paymentRequest);
        code.make();
        o.qr.src = code.createDataURL(4, 8);
        o.qr.hidden = false;
        if (o.qrNote) o.qrNote.hidden = true;
      } catch (err) {
        o.qr.removeAttribute("src");
        o.qr.hidden = true;
        if (o.qrNote) o.qrNote.hidden = false;
        if (global.Logger) global.Logger.warn("ONBOARDING", "invoice QR render failed", { error: String(err) });
      }
    }
    if (o.bolt11) o.bolt11.value = o.paymentRequest;
    if (o.meta) {
      o.meta.textContent = o.amountSats + " sats · " + o.term +
        " · expires " + new Date(o.expiresAt * 1000).toLocaleTimeString();
    }
    if (o.invoiceIdEl) o.invoiceIdEl.textContent = o.invoiceId || "";
  }

  function subscribe(opts) {
    return postJson("/api/onboarding/subscribe", { tier: "managed", plan: opts.plan, email: opts.email });
  }

  function startCard(opts) {
    return postJson("/api/onboarding/card", { tier: "managed", email: opts.email, tenant_id: opts.tenantId });
  }

  function verify(active) {
    return postJson("/api/onboarding/verify", active);
  }

  function lookup(invoiceId) {
    return getJson("/api/onboarding/status?invoiceId=" + encodeURIComponent(invoiceId));
  }

  function claim(opts) {
    var put = opts.setStatus || setState;
    if (!opts.active) return Promise.resolve();
    put(opts.claimStatus, "", "Checking settlement…");
    return verify(opts.active).then(function (res) {
      if (res.ok && res.body.apiKey) {
        if (opts.apiKeyInput) opts.apiKeyInput.value = res.body.apiKey;
        if (opts.endpointEl) opts.endpointEl.textContent = res.body.endpoint || "";
        if (opts.keyBox) opts.keyBox.hidden = false;
        put(opts.claimStatus, "ok", "Key issued — store it now, it is shown once.");
        return;
      }
      put(opts.claimStatus, "warn", res.body.next || res.body.error || "The payment is not settled yet.");
    }).catch(function () {
      put(opts.claimStatus, "error", "Could not reach the billing rail. Try again shortly.");
    });
  }

  function bindCopyButtons(root) {
    var buttons = (root || document).querySelectorAll("[data-copy-target]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener("click", function () {
        var el = document.getElementById(this.getAttribute("data-copy-target"));
        if (!el) return;
        var text = ("value" in el && el.value) ? el.value : el.textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () {});
        var btn = this;
        var original = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = original; }, 1200);
      });
    }
  }

  global.Onboarding = {
    setState: setState,
    setDataState: setDataState,
    validEmail: validEmail,
    postJson: postJson,
    getJson: getJson,
    renderInvoice: renderInvoice,
    subscribe: subscribe,
    startCard: startCard,
    verify: verify,
    lookup: lookup,
    claim: claim,
    bindCopyButtons: bindCopyButtons,
  };
})(window);
