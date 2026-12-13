// Run with node_modules/.bin/esbuild tests/portfolio.test.tsx --bundle --platform=node --jsx=automatic --loader:.css=empty --outfile=/tmp/portfolio-test.cjs && node --test /tmp/portfolio-test.cjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import Landing from "../client/src/pages/LandingPage";
import Demo from "../client/src/pages/DemoPage";
import { normalizeLookup } from "../shared/authorLookup";
import { getPublicAccessState } from "../server/billing";
import { TRIAL_DAYS, TRIAL_TERMS } from "../shared/pricing";

function render(path: string, Page: typeof Landing) {
  return renderToStaticMarkup(<Router ssrPath={path}>
    <QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>
  </Router>);
}

test("ORCID validates check digits and accepts URL, compact and X forms", () => {
  for (const q of ["https://orcid.org/0000-0002-1825-0097", "0000000218250097"])
    assert.equal(normalizeLookup(q), "0000-0002-1825-0097");
  assert.equal(normalizeLookup("0000-0002-1694-233x"), "0000-0002-1694-233X");
  for (const q of ["0000-0002-1825-0098", "0000-0002", "", "orcid.org/invalid"])
    assert.equal(normalizeLookup(q), null);
});
test("existing multilingual and institution searches survive normalization", () => {
  for (const q of ["李明", "أمل, بيروت", "Wei Zhang, Tsinghua", "A5037710835"])
    assert.equal(normalizeLookup(" " + q), q);
});
test("example works offline with one menu, one footer and no claim", () => {
  const demo = render("/demo", Demo);
  assert.equal(demo.match(/<nav /g)?.length, 1);
  assert.equal(demo.match(/<footer /g)?.length, 1);
  assert.equal(demo.match(/https:\/\/doi.org/g)?.length, 2);
  assert.doesNotMatch(demo, /Claim This Profile|researcher\/undefined/i);
  assert.match(demo, /Create my own site/);
});
test("home has a labeled lookup, explicit example and hidden closed menu", () => {
  const home = render("/", Landing);
  assert.match(home, /for="author-name"/);
  assert.match(home, /id="mobile-nav-menu" hidden/);
  assert.match(home, /href="\/demo"/);
  assert.match(home, /Edward N. Lorenz/);
  assert.doesNotMatch(home, /A5037710835/);
  assert.ok(home.includes(TRIAL_TERMS));
});
test("visibility requires approval and ends at trial expiry", () => {
  const now = new Date("2026-01-01");
  const end = new Date(+now + TRIAL_DAYS * 86400000);
  const tenant = { plan: "free", status: "active", trialEndsAt: end };
  assert.equal(getPublicAccessState(tenant as any, now), "pending_review");
  const approved = { ...tenant, claimApprovedAt: now };
  assert.equal(getPublicAccessState(approved as any, now), "active");
  assert.equal(getPublicAccessState(approved as any, end), "trial_expired");
});
