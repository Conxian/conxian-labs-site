import { test, expect } from '@playwright/test';
import path from 'path';
import { pathToFileURL } from 'url';

const STATUS_URL = pathToFileURL(path.resolve('status/index.html')).href;

const STATUS_FIXTURE = {
    schemaVersion: '1.2',
    generatedAt: '2026-12-06T16:00:00.000Z',
    ageMs: 1200,
    total: 3,
    reachable: 3,
    verified: 3,
    aliases: 0,
    down: 0,
    degraded: 0,
    coldStarts: 0,
    rateLimited: 0,
    overall: 'unverified',
    probeStatus: 'operational',
    probeSummary: {
        total: 3,
        verified: 3,
        needsAttention: 0,
        degraded: 0,
        rateLimited: 0,
        unreachable: 0,
    },
    probe: { attempts: 3, attemptTimeoutMs: 18000, totalBudgetMs: 60000 },
    cacheTtlMs: 30000,
    production: { commissioned: 0, operational: 0, degraded: 0, unreachable: 0, unverified: 0, rateLimited: 0 },
    services: [
        {
            id: 'bos', name: 'Business Operating System (BOS)', role: 'State orchestration & governance',
            host: 'bos.conxian-labs.com', state: 'operational', lifecycle: 'uncommissioned',
            httpStatus: 200, latencyMs: 1098, attempts: 1, coldStart: false,
            checkedAt: '2026-12-06T16:00:00.000Z', verified: true, reachable: true,
            alias: false, rateLimited: false, safetyMode: false, route: '/bos',
        },
        {
            id: 'gateway', name: 'Gateway (Fusion & Sentinel)', role: 'Middleware & access control',
            host: 'gateway.conxian.org', state: 'operational', lifecycle: 'uncommissioned',
            httpStatus: 200, latencyMs: 332, attempts: 1, coldStart: false,
            checkedAt: '2026-12-06T16:00:00.000Z', verified: true, reachable: true,
            alias: false, rateLimited: false, safetyMode: false, route: '/docs',
        },
        {
            id: 'nexus', name: 'Conxian Nexus Proof & Price Oracle', role: 'Proof & oracle layer',
            host: 'nexus.conxian.org', state: 'operational', lifecycle: 'uncommissioned',
            httpStatus: 200, latencyMs: 524, attempts: 1, coldStart: false,
            checkedAt: '2026-12-06T16:00:00.000Z', verified: true, reachable: true,
            alias: false, rateLimited: false, safetyMode: false, route: '/research',
        },
    ],
    catalogue: [
        { id: 'market', name: 'Conxian Market Settlement & Fee-Model SDK', kind: 'library', reason: 'Published library. Execution and settlement are not yet live, so there is no runtime to probe.', probed: false },
        { id: 'sdk', name: 'Conxius Enclave SDK', kind: 'library', reason: 'Published library, consumed by services rather than hosted as a separate runtime.', probed: false },
        { id: 'corelibs', name: 'Corelibs Cryptographic Library', kind: 'library', reason: 'Published library, consumed by services rather than hosted as a separate runtime.', probed: false },
        { id: 'platform', name: 'Conxius Platform', kind: 'tooling', reason: 'Development and control-plane scaffolding. No public runtime endpoint to probe.', probed: false },
        { id: 'site', name: 'Conxian Labs site', kind: 'runtime', reason: 'This host answers the probe itself, so it cannot independently verify its own identity.', probed: false },
    ],
    routes: [
        { host: 'nexus.conxian.org', service: 'nexus', resolves: true, address: '104.21.20.224', latencyMs: 21, error: null },
        { host: 'gateway.conxian.org', service: 'gateway', resolves: true, address: '104.21.20.224', latencyMs: 9, error: null },
        { host: 'sdk.conxian.org', service: 'sdk', resolves: false, address: null, latencyMs: 21, error: 'ENOTFOUND' },
        { host: 'platform.conxian.org', service: 'platform', resolves: false, address: null, latencyMs: 22, error: 'ENOTFOUND' },
        { host: 'market.conxian.org', service: 'market', resolves: false, address: null, latencyMs: 22, error: 'ENOTFOUND' },
        { host: 'docs.conxian.org', service: 'corelibs', resolves: true, address: '104.21.20.224', latencyMs: 35, error: null },
        { host: 'bos.conxian-labs.com', service: 'bos', resolves: true, address: '104.21.59.182', latencyMs: 35, error: null },
        { host: 'www.conxian-labs.com', service: 'site', resolves: true, address: '172.67.182.64', latencyMs: 35, error: null },
    ],
};

async function loadWithFixture(page: any, fixture: unknown) {
    await page.addInitScript((payload: any) => {
        const realFetch = window.fetch.bind(window);
        window.fetch = (input: any, init?: any) => {
            const url = typeof input === 'string' ? input : input.url;
            if (url.endsWith('/api/status')) {
                return Promise.resolve(new Response(JSON.stringify(payload), {
                    status: 200,
                    headers: { 'content-type': 'application/json' },
                }));
            }
            return realFetch(input, init);
        };
    }, fixture);
    await page.goto(STATUS_URL);
}

test.describe('Status page', () => {
    test('shows the current reading and separates reachability from commissioning', async ({ page }) => {
        await loadWithFixture(page, STATUS_FIXTURE);

        await expect(page.locator('#overall-label')).toHaveText('All 3 probed runtimes verified');
        await expect(page.locator('#commissioning-pill')).toHaveText('No production commissioning declared');
        await expect(page.locator('#cx-status-text')).toHaveText('Probed runtimes verified');
        await expect(page.locator('#cx-status-pill')).toHaveAttribute('title', 'Probed runtimes verified; production commissioning not declared');
        await expect(page.locator('#status-summary .metric')).toHaveCount(5);
        await expect(page.locator('#status-groups .status-card')).toHaveCount(3);
        await expect(page.locator('.status-group-head h2')).toHaveText('Probed — not production-commissioned');
        await expect(page.locator('.status-card .state-pill')).toHaveText(['Verified', 'Verified', 'Verified']);

        await expect(page.locator('#catalogue-body tr')).toHaveCount(5);
        await expect(page.locator('#route-body tr')).toHaveCount(8);
        await expect(page.locator('#route-summary')).toContainText('5 of 8 declared hosts resolve');
        await expect(page.locator('#schema-version')).toHaveText('1.2');
        await expect(page.locator('#method-probe')).toContainText('3 attempts');
        await expect(page.locator('#method-probe')).toContainText('18.0s');
        await expect(page.locator('#method-probe')).toContainText('60.0s');
        await expect(page.locator('#method-probe')).toContainText('30 seconds');

        await expect(page.locator('.status-updates a[href="/api/status"]')).toHaveCount(1);
        await expect(page.locator('.status-updates a[href="/api/services"]')).toHaveCount(1);
        await expect(page.locator('.status-updates a[href*="incident.yml"]')).toHaveCount(1);
    });

    test('does not turn a throttle into a production outage', async ({ page }) => {
        const degraded = JSON.parse(JSON.stringify(STATUS_FIXTURE));
        degraded.probeStatus = 'degraded';
        degraded.rateLimited = 1;
        degraded.probeSummary.verified = 2;
        degraded.probeSummary.needsAttention = 1;
        degraded.probeSummary.rateLimited = 1;
        degraded.services[0] = {
            ...degraded.services[0],
            state: 'rate-limited',
            httpStatus: 429,
            verified: false,
            rateLimited: true,
        };
        await loadWithFixture(page, degraded);

        await expect(page.locator('#overall-label')).toHaveText('1 of 3 probed runtimes need attention');
        await expect(page.locator('#overall-dot')).toHaveClass(/degraded/);
        await expect(page.locator('#cx-status-text')).toHaveText('Probed runtimes degraded');
        await expect(page.locator('.status-card[data-state="rate-limited"]')).toHaveCount(1);
        await expect(page.locator('.status-card[data-state="rate-limited"] .state-pill')).toHaveText('Rate limited');
        await expect(page.locator('.status-card[data-state="rate-limited"] .alias-note')).toContainText('HTTP 429');
    });

    test('keeps the reading readable on a phone', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 900 });
        await loadWithFixture(page, STATUS_FIXTURE);

        await expect(page.locator('#status-groups .status-card')).toHaveCount(3);
        const bodyOverflows = await page.locator('body').evaluate((el) => el.scrollWidth > el.clientWidth);
        expect(bodyOverflows).toBe(false);
        const rowDisplay = await page.locator('#catalogue-body tr').first().evaluate((el) => getComputedStyle(el).display);
        expect(rowDisplay).toBe('block');
        const firstLabel = await page.locator('#catalogue-body td').first().evaluate((el) => getComputedStyle(el, '::before').content);
        expect(firstLabel).toContain('Surface');
    });
});
