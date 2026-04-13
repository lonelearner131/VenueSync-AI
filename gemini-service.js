/**
 * @fileoverview gemini-service.js
 *
 * Provides all AI communication for VenueSync using the official
 * Google Generative AI JavaScript SDK loaded directly from the ESM CDN.
 *
 * This module is intentionally side-effect-free on import — it only
 * exports pure functions. All stateful operations (localStorage reads,
 * DOM mutations for the modal) are triggered explicitly by the caller.
 *
 * @module gemini-service
 */

import { GoogleGenerativeAI } from 'https://esm.run/@google/generative-ai';

// ─── Constants ─────────────────────────────────────────────────────────────

/**
 * The localStorage key under which the Gemini API key is persisted.
 * Using a named constant prevents typos across call-sites.
 * @constant {string}
 */
const LOCAL_STORAGE_KEY = 'GEMINI_API_KEY';

/**
 * The Gemini model identifier used for all chat completions.
 * gemini-1.5-flash is optimised for low-latency, high-throughput use-cases
 * and supports system instructions natively.
 * @constant {string}
 */
const GEMINI_MODEL = 'gemini-3.1-flash-lite-preview';

/**
 * Hard timeout (milliseconds) applied to every generateContent call.
 * If the SDK does not resolve within this window the returned Promise
 * is rejected with a user-friendly timeout message.
 * @constant {number}
 */
const REQUEST_TIMEOUT_MS = 10_000;

// ─── API Key Management ────────────────────────────────────────────────────

/**
 * Reads the stored Gemini API key from localStorage.
 *
 * @returns {string|null} The stored key string, or `null` if none has
 *   been saved yet.
 *
 * @example
 * const key = getStoredApiKey();
 * if (key) console.log('Key found:', key.slice(0, 6) + '…');
 */
export function getStoredApiKey() {
    return localStorage.getItem(LOCAL_STORAGE_KEY);
}

/**
 * Persists a Gemini API key to localStorage after trimming surrounding
 * whitespace.  Subsequent calls overwrite the previous value.
 *
 * @param {string} key - The raw API key string entered by the user.
 *   Must be non-empty after trimming.
 * @returns {void}
 *
 * @example
 * saveApiKey('  AIzaSy… '); // stored as 'AIzaSy…'
 */
export function saveApiKey(key) {
    localStorage.setItem(LOCAL_STORAGE_KEY, key.trim());
}

/**
 * Removes any previously stored API key from localStorage.
 * Useful for "reset" or "sign-out" flows so the key modal will reappear
 * on the next API call.
 *
 * @returns {void}
 *
 * @example
 * clearApiKey(); // user must re-enter their key on next request
 */
export function clearApiKey() {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
}

// ─── API Key Modal ─────────────────────────────────────────────────────────

/**
 * Dynamically creates and injects an accessible modal dialog that asks
 * the user for their Gemini API key, then resolves with the entered value.
 *
 * Accessibility features:
 * - `role="dialog"` and `aria-modal="true"` communicate the context to
 *   screen readers.
 * - `aria-labelledby` and `aria-describedby` link visible text to the
 *   dialog role.
 * - The password input receives programmatic focus immediately so keyboard
 *   users do not need to tab into the modal.
 * - Inline validation error uses `aria-live="assertive"` so the error is
 *   announced immediately without a page reload.
 *
 * The key is saved via {@link saveApiKey} before the Promise resolves, so
 * callers receive the trimmed, persisted value.
 *
 * @returns {Promise<string>} Resolves with the validated, non-empty API key
 *   once the user submits the form.  Never rejects — the modal cannot be
 *   dismissed without a valid submission.
 */
export function promptForApiKey() {
    return new Promise((resolve) => {
        /* ── Overlay (full-screen scrim) ──────────────────────────────── */
        const overlay = document.createElement('div');
        overlay.id = 'api-key-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'modal-title');
        overlay.setAttribute('aria-describedby', 'modal-desc');

        /* ── Modal card ───────────────────────────────────────────────── */
        const modal = document.createElement('div');
        modal.id = 'api-key-modal';
        modal.innerHTML = `
            <h2 id="modal-title">Gemini API Key Required</h2>
            <p id="modal-desc">
                Your key is stored only in this browser's localStorage and
                travels directly to Google's API — it is never proxied or logged.
            </p>
            <form id="api-key-form" novalidate>
                <label for="api-key-input">Paste your Gemini API Key</label>
                <input
                    type="password"
                    id="api-key-input"
                    placeholder="AIza…"
                    aria-label="Gemini API key input"
                    autocomplete="off"
                    required
                />
                <p id="api-key-error" class="modal-error" aria-live="assertive" hidden>
                    Please enter a valid API key.
                </p>
                <button type="submit" aria-label="Save API key and continue">
                    Save &amp; Continue
                </button>
            </form>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        /* Auto-focus the input for keyboard users */
        requestAnimationFrame(() => {
            const input = document.getElementById('api-key-input');
            if (input) input.focus();
        });

        /* ── Form submit handler ──────────────────────────────────────── */
        document.getElementById('api-key-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const input = document.getElementById('api-key-input');
            const errorEl = document.getElementById('api-key-error');
            const key = input ? input.value.trim() : '';

            if (!key) {
                errorEl.hidden = false;
                return;
            }

            saveApiKey(key);
            overlay.remove();
            resolve(key);
        });
    });
}

/**
 * Returns the stored Gemini API key, showing the interactive key-entry
 * modal if no key is currently persisted in localStorage.
 *
 * This is the single authoritative entry point for key retrieval.
 * All other functions that need the key call this helper rather than
 * reading localStorage directly.
 *
 * @returns {Promise<string>} The valid, non-empty API key.
 *
 * @example
 * const key = await ensureApiKey();
 * // key is guaranteed to be a non-empty string
 */
export async function ensureApiKey() {
    const existing = getStoredApiKey();
    if (existing) return existing;
    return promptForApiKey();
}

// ─── Gemini SDK Client ─────────────────────────────────────────────────────

/**
 * Sends a natural-language user message to the Gemini API and returns the
 * model's text reply, grounded in the caller-supplied live venue data.
 *
 * ### How it works
 * 1. Calls {@link ensureApiKey} — shows the key modal on first use.
 * 2. Instantiates {@link GoogleGenerativeAI} with the retrieved key.
 * 3. Resolves the `gemini-1.5-flash` model with a system instruction that
 *    injects the current {@link VenueContext} data as JSON.
 * 4. Wraps `model.generateContent()` in a `Promise.race` against a
 *    {@link REQUEST_TIMEOUT_MS}-millisecond rejection timer so the UI
 *    never hangs indefinitely.
 * 5. Safely traverses the SDK response structure and returns the trimmed
 *    text of the first candidate.
 *
 * ### Error taxonomy
 * | Condition | Error message |
 * |---|---|
 * | No API key entered | (modal blocks; never reaches this fn) |
 * | Request exceeds 10-second timeout | "timed out after 10 seconds…" |
 * | SDK / network throws | Propagated with original message |
 * | Empty or malformed response | "returned an empty response…" |
 *
 * @param {string} userMessage
 *   The raw text typed by the user in the chat input.
 * @param {{ getContextData: () => Array<{label: string, value: string}> }} venueContext
 *   The live VenueContext object from `app.js`.  Its `getContextData()`
 *   method is called to produce the JSON injected into the system prompt.
 * @returns {Promise<string>}
 *   Resolves with the trimmed text of the model's first response candidate.
 * @throws {Error}
 *   Rejects with a descriptive, user-facing error message on timeout,
 *   network failure, or an empty/unexpected model response.
 *
 * @example
 * try {
 *   const reply = await askVenueSync('Where is the nearest restroom?', VenueContext);
 *   console.log(reply);
 * } catch (err) {
 *   console.error('AI unavailable:', err.message);
 * }
 */
export async function askVenueSync(userMessage, venueContext) {
    /* ── 1. Retrieve (or prompt for) the API key ─────────────────────── */
    const apiKey = await ensureApiKey();

    /* ── 2. Instantiate the official SDK client ──────────────────────── */
    const genAI = new GoogleGenerativeAI(apiKey);

    /* ── 3. Build the system instruction grounded in live venue data ─── */
    const systemInstruction =
        'You are VenueSync, the AI coordinator for this stadium. ' +
        'Be concise, helpful, and base your answers strictly on the ' +
        'following live data: ' +
        JSON.stringify(venueContext.getContextData());

    /* ── 4. Resolve the target model with system instruction ─────────── */
    const model = genAI.getGenerativeModel({
        model: GEMINI_MODEL,
        systemInstruction
    });

    /* ── 5. Race generateContent against a hard timeout ─────────────── */
    const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
            () => reject(new Error(
                'The request to VenueSync AI timed out after 10 seconds. ' +
                'Please check your connection and try again.'
            )),
            REQUEST_TIMEOUT_MS
        )
    );

    const result = await Promise.race([
        model.generateContent(userMessage),
        timeoutPromise
    ]);

    /* ── 6. Safely extract the text from the SDK response ────────────── */
    const text = result?.response?.text?.();

    if (!text || text.trim() === '') {
        throw new Error(
            'VenueSync AI returned an empty response. ' +
            'Please rephrase your question and try again.'
        );
    }

    return text.trim();
}
