/* The assurance offer on /commercial has to carry five facts and no others.
 *
 * A direct-response page converts on proof: named clients, measured outcomes, a testimonial wall.
 * This site has none of those and may not pretend to, so the tests below assert what the page does
 * claim — a published price, a capacity that comes from the delivery model, a guarantee we can
 * keep, and an application route — and equally that it does not claim an outcome it cannot show.
 *
 * Prices are duplicated from the offer catalogue in conxian-business on purpose: the site must be
 * readable without that repository, and a drift between them is caught by the business-side
 * scorecard rather than by a shared import that would make the page unbuildable alone.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const PAGE = path.join(__dirname, "..", "commercial", "index.html");
const html = fs.readFileSync(PAGE, "utf8");
const section = html.slice(
  html.indexOf('id="assurance-offer"'),
  html.indexOf('id="proof-links"'),
);

test("the offer section exists on /commercial", () => {
  assert.ok(section.length > 0, "commercial page must carry an assurance offer section");
  assert.match(section, /id="assurance-offer-title"/, "the section needs a heading for its label");
});

test("every published price is on the page", () => {
  for (const price of ["R22,500", "R45,000", "R9,500"]) {
    assert.ok(section.includes(price), `offer section must publish ${price}`);
  }
});

test("capacity is stated and traced to the delivery model", () => {
  assert.match(section, /Four scans a month/, "capacity must be stated as a number");
  assert.match(section, /delivery model/, "capacity must say where the number comes from");
  assert.match(section, /44 scans a year/, "the derivation must be visible, not asserted");
});

test("the guarantee is a delivery guarantee, and says so", () => {
  assert.match(section, /refunded in full/, "the guarantee must state the remedy");
  assert.match(section, /do not offer an outcome guarantee/i,
    "the guarantee must say what it is not, or it reads as an outcome promise");
});

test("the price is framed against the alternative, with the source", () => {
  assert.match(section, /145/, "the withdrawn-application count is the frame");
  assert.match(section, /24/, "the refused-application count is the frame");
  assert.match(section, /11 December 2026/, "the frame must be dated");
});

test("the application route carries the eight questions", () => {
  assert.match(section, /mailto:assurance@conxian-labs\.com/, "an application route must exist");
  assert.match(section, /application-only/i, "the filter must be stated");
  const href = section.match(/href="(mailto:[^"]+)"/)[1];
  const body = decodeURIComponent(href);
  for (let i = 1; i <= 8; i += 1) {
    assert.ok(body.includes(`${i}.`), `the application body must carry question ${i}`);
  }
});

test("the disqualifiers are on the page, not only in the contract", () => {
  assert.match(section, /Not for you if/, "the anti-persona must be visible");
  for (const decline of ["custody", "licence will be granted", "credit decisions", "token"]) {
    assert.ok(section.includes(decline), `the page must decline ${decline}`);
  }
});

test("no outcome claim, no percentage, no testimonial", () => {
  // A number followed by a percent sign is an outcome claim this company cannot evidence.
  assert.doesNotMatch(section, /\d\s?%/, "the offer section must not publish an outcome percentage");
  for (const forbidden of ["testimonial", "five stars", "our clients say", "clients get an average"]) {
    assert.ok(!section.toLowerCase().includes(forbidden),
      `the offer section must not claim ${forbidden}: no client has been delivered to`);
  }
});
