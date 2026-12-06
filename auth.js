/* Customer identity for the public site.
 *
 * Google and Microsoft are standard OpenID Connect providers, so both use the
 * same authorization-code + PKCE flow. Identity is kept in a signed, HttpOnly
 * session cookie; the site stores no user table and holds no directory data.
 * SSO stays off unless a session secret and a complete provider pair are set,
 * so an unconfigured deployment keeps the existing invoice-ID journey.
 */
"use strict";

const jwt = require("jsonwebtoken");
const { Issuer, generators } = require("openid-client");

const SESSION_COOKIE = "cx_session";
const TRANSIENT_COOKIE = "cx_oidc";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const TRANSIENT_TTL_SECONDS = 10 * 60;
const ISSUER = "conxian-labs-site";
const AUDIENCE = "conxian-labs-site";

function env(name) {
  return (process.env[name] || "").trim();
}

function siteBaseUrl() {
  return (env("SITE_BASE_URL") || "https://www.conxian-labs.com").replace(/\/+$/, "");
}

function sessionSecret() {
  const secret = env("SESSION_SECRET");
  return secret.length >= 32 ? secret : null;
}

function providerConfigs() {
  return [
    {
      id: "google",
      name: "Google",
      issuer: "https://accounts.google.com",
      clientId: env("GOOGLE_CLIENT_ID"),
      clientSecret: env("GOOGLE_CLIENT_SECRET"),
      scopes: "openid email profile",
    },
    {
      id: "microsoft",
      name: "Microsoft",
      issuer: env("MICROSOFT_OIDC_ISSUER") || "https://login.microsoftonline.com/common/v2.0",
      clientId: env("MICROSOFT_CLIENT_ID"),
      clientSecret: env("MICROSOFT_CLIENT_SECRET"),
      scopes: "openid email profile",
    },
  ];
}

function providers() {
  if (!sessionSecret()) return [];
  return providerConfigs().filter((p) => p.clientId && p.clientSecret);
}

function providerById(id) {
  return providers().find((p) => p.id === id) || null;
}

function redirectUri(provider) {
  return `${siteBaseUrl()}/auth/${provider.id}/callback`;
}

const clients = new Map();

async function clientFor(provider) {
  if (clients.has(provider.id)) return clients.get(provider.id);
  const issuer = await Issuer.discover(provider.issuer);
  const client = new issuer.Client({
    client_id: provider.clientId,
    client_secret: provider.clientSecret,
    redirect_uris: [redirectUri(provider)],
    response_types: ["code"],
  });
  clients.set(provider.id, client);
  return client;
}

function sign(payload, ttlSeconds) {
  return jwt.sign(payload, sessionSecret(), {
    algorithm: "HS256",
    expiresIn: ttlSeconds,
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

function verify(token) {
  return jwt.verify(token, sessionSecret(), {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

// An absent or malformed transient cookie is an unauthenticated caller, not a
// reason to skip verification. Always run the signature check and turn any
// failure into the same null result.
function verifyTransient(token) {
  try {
    return verify(token);
  } catch {
    return null;
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function cookie(name, value, maxAgeSeconds) {
  const secure = env("NODE_ENV") === "production" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSeconds}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

function setCookie(res, name, value, maxAgeSeconds) {
  res.append("Set-Cookie", cookie(name, value, maxAgeSeconds));
}

function clearCookie(res, name) {
  res.append("Set-Cookie", cookie(name, "", 0));
}

function currentAccount(req) {
  if (!sessionSecret()) return null;
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  try {
    const claims = verify(token);
    if (claims.kind !== "session" || !claims.email) return null;
    return {
      sub: claims.sub,
      email: claims.email,
      name: claims.name || claims.email,
      provider: claims.provider || null,
    };
  } catch {
    return null;
  }
}

function providersHandler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.json({ providers: providers().map(({ id, name }) => ({ id, name })) });
}

function accountHandler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const account = currentAccount(req);
  res.json({ authenticated: Boolean(account), account });
}

async function startHandler(req, res, next) {
  try {
    const provider = providerById(req.params.provider);
    if (!provider) {
      return res.status(404).json({ error: "This sign-in provider is not configured", code: "sso_not_configured" });
    }
    const client = await clientFor(provider);
    const state = generators.state();
    const nonce = generators.nonce();
    const codeVerifier = generators.codeVerifier();
    const transient = sign(
      { kind: "oidc", provider: provider.id, state, nonce, codeVerifier },
      TRANSIENT_TTL_SECONDS,
    );
    setCookie(res, TRANSIENT_COOKIE, transient, TRANSIENT_TTL_SECONDS);
    const authorizationUrl = client.authorizationUrl({
      scope: provider.scopes,
      state,
      nonce,
      code_challenge: generators.codeChallenge(codeVerifier),
      code_challenge_method: "S256",
      redirect_uri: redirectUri(provider),
    });
    return res.redirect(authorizationUrl);
  } catch (error) {
    return next(error);
  }
}

async function callbackHandler(req, res, next) {
  try {
    const provider = providerById(req.params.provider);
    if (!provider) {
      return res.status(404).json({ error: "This sign-in provider is not configured", code: "sso_not_configured" });
    }
    const transient = verifyTransient(readCookie(req, TRANSIENT_COOKIE));
    if (!transient || transient.kind !== "oidc" || transient.provider !== provider.id) {
      return res.status(400).send("Sign-in session expired or does not match this provider. Return to the account page and try again.");
    }
    const client = await clientFor(provider);
    const tokens = await client.callback(redirectUri(provider), client.callbackParams(req), {
      state: transient.state,
      nonce: transient.nonce,
      code_verifier: transient.codeVerifier,
    });
    const claims = tokens.claims();
    if (!claims || !claims.sub) {
      return res.status(502).send("The identity provider returned no subject.");
    }
    if (claims.email_verified === false) {
      return res.status(403).send("The identity provider has not verified that email address.");
    }
    if (!claims.email) {
      return res.status(403).send("The identity provider returned no email address.");
    }
    const session = sign(
      {
        kind: "session",
        sub: claims.sub,
        email: String(claims.email).toLowerCase(),
        name: claims.name || claims.email,
        provider: provider.id,
      },
      SESSION_TTL_SECONDS,
    );
    clearCookie(res, TRANSIENT_COOKIE);
    setCookie(res, SESSION_COOKIE, session, SESSION_TTL_SECONDS);
    return res.redirect("/account");
  } catch (error) {
    return next(error);
  }
}

function logoutHandler(req, res) {
  clearCookie(res, SESSION_COOKIE);
  res.redirect("/account");
}

module.exports = {
  providersHandler,
  accountHandler,
  startHandler,
  callbackHandler,
  logoutHandler,
  currentAccount,
  siteBaseUrl,
};
