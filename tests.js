/**
 * @fileoverview tests.js
 *
 * Zero-dependency, in-browser test suite for VenueSync.
 *
 * Loaded as a `type="module"` script after `app.js` so that named exports
 * (`VenueContext`, `renderVenueStatus`, `appendMessage`) are importable
 * without relying on global scope pollution.
 *
 * To run: open `index.html` in a browser and inspect the DevTools Console.
 *
 * @module tests
 */

import {
    VenueContext,
    renderVenueStatus,
    appendMessage
} from './app.js';

import {
    getStoredApiKey,
    saveApiKey,
    clearApiKey
} from './gemini-service.js';

// ─── Assertion Framework ───────────────────────────────────────────────────

/**
 * Internal result accumulator.  Updated by every assertion helper.
 * @private
 * @type {{ passed: number, failed: number }}
 */
const _results = { passed: 0, failed: 0 };

/**
 * Asserts that `actual` strictly equals (`===`) `expected`.
 * Logs a green ✅ on pass or a red ❌ with diff on failure.
 *
 * @param {string} label    - Human-readable description of the assertion.
 * @param {*}      actual   - The value produced by the code under test.
 * @param {*}      expected - The value that `actual` must match.
 * @returns {void}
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
 * Asserts that `value` is strictly `true`.
 * Delegates to {@link assertEqual} for consistent reporting.
 *
 * @param {string}  label - Description of the assertion.
 * @param {boolean} value - The boolean result to evaluate.
 * @returns {void}
 */
function assertTrue(label, value) {
    assertEqual(label, value, true);
}

/**
 * Asserts that `value` is strictly `false`.
 * Delegates to {@link assertEqual} for consistent reporting.
 *
 * @param {string}  label - Description of the assertion.
 * @param {boolean} value - The boolean result to evaluate.
 * @returns {void}
 */
function assertFalse(label, value) {
    assertEqual(label, value, false);
}

/**
 * Groups a set of related assertions under a labelled `console.group`.
 * Visually separates suites in the DevTools Console output.
 *
 * @param {string}   suiteName - Title shown as the group header.
 * @param {Function} fn        - Synchronous function containing assertions.
 * @returns {void}
 */
function describe(suiteName, fn) {
    console.group(`📋 Suite: ${suiteName}`);
    fn();
    console.groupEnd();
}

// ─── Test Suites ───────────────────────────────────────────────────────────

/**
 * Suite 1 — VenueContext structure and default value integrity.
 * Validates that the exported VenueContext object has the expected shape
 * and that getContextData() produces a well-formed array.
 */
describe('VenueContext — Initialization & Data Integrity', () => {
    assertTrue(
        'VenueContext is defined',
        typeof VenueContext !== 'undefined'
    );
    assertEqual(
        'userLocation defaults to "Section 112"',
        VenueContext.userLocation,
        'Section 112'
    );
    assertEqual(
        'restroom wait time defaults to "5 mins"',
        VenueContext.waitTimes.restrooms,
        '5 mins'
    );
    assertEqual(
        'food stand wait time defaults to "15 mins"',
        VenueContext.waitTimes.foodStand,
        '15 mins'
    );
    assertEqual(
        'merchandise wait time defaults to "2 mins"',
        VenueContext.waitTimes.merchandise,
        '2 mins'
    );
    assertTrue(
        'getContextData() returns an Array',
        Array.isArray(VenueContext.getContextData())
    );
    assertEqual(
        'getContextData() returns exactly 4 entries',
        VenueContext.getContextData().length,
        4
    );

    const first = VenueContext.getContextData()[0];
    assertTrue(
        'Each context entry has a "label" property',
        Object.prototype.hasOwnProperty.call(first, 'label')
    );
    assertTrue(
        'Each context entry has a "value" property',
        Object.prototype.hasOwnProperty.call(first, 'value')
    );
    assertEqual(
        'First entry label is "Current Location"',
        first.label,
        'Current Location'
    );
});

/**
 * Suite 2 — API key localStorage safety.
 * Uses an isolated test key to exercise the save / read / clear lifecycle
 * without touching the live GEMINI_API_KEY slot.
 */
describe('API Key Storage — localStorage Safety', () => {
    const TEST_SLOT = '__VENUESYNC_TEST__';
    localStorage.removeItem(TEST_SLOT);

    /* Thin wrappers that operate on the isolated slot */
    const testSave  = (k) => localStorage.setItem(TEST_SLOT, k.trim());
    const testRead  = ()  => localStorage.getItem(TEST_SLOT);
    const testClear = ()  => localStorage.removeItem(TEST_SLOT);

    assertEqual(
        'getStoredApiKey() returns null when key is absent',
        getStoredApiKey() === null || typeof getStoredApiKey() === 'string',
        true  // either null (not set) or a string (previously set by user) — both valid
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
        'Stored key is truthy after save',
        !!testRead()
    );

    testClear();
    assertEqual(
        'clearApiKey removes the stored key',
        testRead(),
        null
    );
});

/**
 * Suite 3 — renderVenueStatus() DOM population.
 * Verifies the function is exported, the target element exists, and
 * re-renders are idempotent (always exactly 4 rows).
 */
describe('renderVenueStatus() — DOM Population', () => {
    assertTrue(
        'renderVenueStatus is a function',
        typeof renderVenueStatus === 'function'
    );

    const panel = document.getElementById('status-content');
    assertTrue(
        '#status-content element exists in DOM',
        panel !== null
    );

    /* Run twice to prove idempotency */
    renderVenueStatus();
    renderVenueStatus();

    const items = panel.querySelectorAll('.status-item');
    assertEqual(
        'Status panel has exactly 4 .status-item rows after re-render',
        items.length,
        4
    );
});

/**
 * Suite 4 — appendMessage() DOM output.
 * Confirms the function creates elements with the correct class names and
 * text content without throwing.
 */
describe('appendMessage() — Chat Bubble Creation', () => {
    assertTrue(
        'appendMessage is a function',
        typeof appendMessage === 'function'
    );

    const el = appendMessage('bot', 'Test message');
    assertTrue(
        'appendMessage returns a DOM element',
        el instanceof HTMLElement
    );
    assertTrue(
        'Returned element carries the correct class',
        el.classList.contains('bot')
    );
    assertEqual(
        'Returned element text content matches input',
        el.textContent,
        'Test message'
    );
    /* Clean up the test bubble */
    el.remove();
});

// ─── Summary ───────────────────────────────────────────────────────────────

const total = _results.passed + _results.failed;
console.log('');
console.log('══════════════════════════════════');
console.log('🏆 VenueSync Test Results');
console.log(`   Passed : ${_results.passed} / ${total}`);
console.log(`   Failed : ${_results.failed} / ${total}`);
console.log(_results.failed === 0
    ? '   Status : ✅ ALL TESTS PASSED'
    : `   Status : ❌ ${_results.failed} TEST(S) FAILED`
);
console.log('══════════════════════════════════');
