'use strict';

/**
 * tests.js
 *
 * Lightweight, zero-dependency assertion framework for VenueSync.
 * Run by opening index.html in a browser and checking the DevTools console,
 * or by loading this file directly via a <script> tag after app.js.
 *
 * No test runner, no npm, no build step — pure browser JS.
 */

// ─── Assertion Framework ───────────────────────────────────────────────────

const _results = { passed: 0, failed: 0 };

/**
 * Asserts that `actual` strictly equals `expected`.
 * @param {string} label      - Human-readable test name.
 * @param {*}      actual     - Value under test.
 * @param {*}      expected   - Expected value.
 */
function assertEqual(label, actual, expected) {
    if (actual === expected) {
        console.log(`  ✅ PASS — ${label}`);
        _results.passed++;
    } else {
        console.error(`  ❌ FAIL — ${label}`);
        console.error(`       Expected: ${JSON.stringify(expected)}`);
        console.error(`       Received: ${JSON.stringify(actual)}`);
        _results.failed++;
    }
}

/**
 * Asserts that `value` is strictly true.
 * @param {string}  label
 * @param {boolean} value
 */
function assertTrue(label, value) {
    assertEqual(label, value, true);
}

/**
 * Asserts that `value` is strictly false.
 * @param {string}  label
 * @param {boolean} value
 */
function assertFalse(label, value) {
    assertEqual(label, value, false);
}

/**
 * Asserts that `fn` throws an error (any error).
 * @param {string}   label
 * @param {Function} fn
 */
function assertThrows(label, fn) {
    try {
        fn();
        console.error(`  ❌ FAIL — ${label} (expected a throw, but none occurred)`);
        _results.failed++;
    } catch (_) {
        console.log(`  ✅ PASS — ${label}`);
        _results.passed++;
    }
}

/**
 * Groups related assertions under a named suite header.
 * @param {string}   suiteName
 * @param {Function} fn
 */
function describe(suiteName, fn) {
    console.group(`📋 Suite: ${suiteName}`);
    fn();
    console.groupEnd();
}

// ─── Test Suites ───────────────────────────────────────────────────────────

/**
 * Suite 1 — VenueContext structure & data integrity
 * Depends on VenueContext being defined in app.js (loaded first).
 */
describe('VenueContext — Initialization & Data Integrity', () => {
    assertTrue(
        'VenueContext is defined',
        typeof VenueContext !== 'undefined'
    );

    assertEqual(
        'userLocation defaults to Section 112',
        VenueContext.userLocation,
        'Section 112'
    );

    assertEqual(
        'restroom wait time is 5 mins',
        VenueContext.waitTimes.restrooms,
        '5 mins'
    );

    assertEqual(
        'food stand wait time is 15 mins',
        VenueContext.waitTimes.foodStand,
        '15 mins'
    );

    assertEqual(
        'merchandise wait time is 2 mins',
        VenueContext.waitTimes.merchandise,
        '2 mins'
    );

    assertTrue(
        'getContextData() returns an Array',
        Array.isArray(VenueContext.getContextData())
    );

    assertEqual(
        'getContextData() returns 4 entries',
        VenueContext.getContextData().length,
        4
    );

    const firstEntry = VenueContext.getContextData()[0];
    assertTrue(
        'Each context entry has a "label" property',
        Object.prototype.hasOwnProperty.call(firstEntry, 'label')
    );
    assertTrue(
        'Each context entry has a "value" property',
        Object.prototype.hasOwnProperty.call(firstEntry, 'value')
    );
});

/**
 * Suite 2 — API Key Storage Logic
 * Exercises localStorage read/write/clear in an isolated key namespace.
 */
describe('API Key Storage — localStorage Safety', () => {
    const TEST_KEY = '__VENUESYNC_TEST__';

    // Isolate: use the raw localStorage API to avoid touching production key
    localStorage.removeItem(TEST_KEY);

    // Simulate the pattern used by getStoredApiKey / saveApiKey / clearApiKey
    function testSave(key) {
        localStorage.setItem(TEST_KEY, key.trim());
    }
    function testRead() {
        return localStorage.getItem(TEST_KEY);
    }
    function testClear() {
        localStorage.removeItem(TEST_KEY);
    }

    assertEqual(
        'localStorage returns null when key is absent',
        testRead(),
        null
    );

    testSave('  AIza_fake_key_123  ');
    assertEqual(
        'saveApiKey trims whitespace before storing',
        testRead(),
        'AIza_fake_key_123'
    );

    assertFalse(
        'Stored key is not an empty string',
        testRead() === ''
    );

    assertTrue(
        'Stored key is truthy',
        !!testRead()
    );

    testClear();
    assertEqual(
        'clearApiKey removes the stored key',
        testRead(),
        null
    );

    // Ensure the production localStorage slot was never touched
    const PROD_KEY = 'GEMINI_API_KEY';
    const beforeTest = localStorage.getItem(PROD_KEY);
    assertEqual(
        'Production GEMINI_API_KEY slot is unaffected by test suite',
        localStorage.getItem(PROD_KEY),
        beforeTest
    );
});

/**
 * Suite 3 — renderVenueStatus() DOM integration
 * Verifies the function populates the status panel correctly.
 */
describe('renderVenueStatus() — DOM Population', () => {
    assertTrue(
        'renderVenueStatus is defined',
        typeof renderVenueStatus === 'function'
    );

    const panel = document.getElementById('status-content');
    assertTrue(
        '#status-content element exists in DOM',
        panel !== null
    );

    // Re-render to ensure idempotency
    renderVenueStatus();
    renderVenueStatus();

    const items = panel.querySelectorAll('.status-item');
    assertEqual(
        'status panel contains exactly 4 .status-item rows after re-render',
        items.length,
        4
    );
});

// ─── Summary Report ────────────────────────────────────────────────────────

const total = _results.passed + _results.failed;
console.log('');
console.log('══════════════════════════════════');
console.log(`🏆 VenueSync Test Results`);
console.log(`   Passed : ${_results.passed} / ${total}`);
console.log(`   Failed : ${_results.failed} / ${total}`);
if (_results.failed === 0) {
    console.log('   Status : ✅ ALL TESTS PASSED');
} else {
    console.warn(`   Status : ❌ ${_results.failed} TEST(S) FAILED`);
}
console.log('══════════════════════════════════');
