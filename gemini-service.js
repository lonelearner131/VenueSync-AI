'use strict';

/**
 * gemini-service.js
 *
 * Handles all communication with the Gemini REST API.
 * API keys are never hardcoded — they are read from localStorage
 * and collected via a secure UI modal if not yet stored.
 */

const GEMINI_API_ENDPOINT =
    'https://generativelanguage.googleapis.com/v1beta/models/gemma-4-26b-a4b-it:generatecontent';
const LOCAL_STORAGE_KEY = 'GEMINI_API_KEY';

/** Maximum milliseconds to wait for the Gemini API before aborting. */
const REQUEST_TIMEOUT_MS = 10_000;

// ─── API Key Management ────────────────────────────────────────────────────

/**
 * Returns the stored API key from localStorage, or null if absent.
 * @returns {string|null}
 */
function getStoredApiKey() {
    return localStorage.getItem(LOCAL_STORAGE_KEY);
}

/**
 * Persists the API key to localStorage.
 * @param {string} key
 */
function saveApiKey(key) {
    localStorage.setItem(LOCAL_STORAGE_KEY, key.trim());
}

/**
 * Removes any previously stored API key (utility for reset flows).
 */
function clearApiKey() {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
}

// ─── API Key Modal ─────────────────────────────────────────────────────────

/**
 * Creates and displays an accessible modal dialog that prompts the
 * evaluator to paste their Gemini API key.  Resolves with the key
 * once the user submits a non-empty value.
 *
 * @returns {Promise<string>} The API key entered by the user.
 */
function promptForApiKey() {
    return new Promise((resolve) => {
        // ── Overlay ──────────────────────────────────────────────────────
        const overlay = document.createElement('div');
        overlay.id = 'api-key-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'modal-title');
        overlay.setAttribute('aria-describedby', 'modal-desc');

        // ── Modal Box ────────────────────────────────────────────────────
        const modal = document.createElement('div');
        modal.id = 'api-key-modal';

        modal.innerHTML = `
            <h2 id="modal-title">Gemini API Key Required</h2>
            <p id="modal-desc">
                Your key is stored only in your browser's localStorage and is
                never sent anywhere other than directly to Google's API.
            </p>
            <form id="api-key-form" novalidate>
                <label for="api-key-input">Paste your Gemini API Key</label>
                <input
                    type="password"
                    id="api-key-input"
                    placeholder="AIza..."
                    aria-label="Gemini API key input"
                    autocomplete="off"
                    required
                />
                <p id="api-key-error" class="modal-error" aria-live="assertive" hidden>
                    Please enter a valid API key.
                </p>
                <button type="submit" aria-label="Save API key and continue">
                    Save & Continue
                </button>
            </form>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        // Focus the input field immediately for keyboard users
        requestAnimationFrame(() => {
            const input = document.getElementById('api-key-input');
            if (input) input.focus();
        });

        // ── Form Submission ──────────────────────────────────────────────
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
 * Returns the Gemini API key from localStorage, prompting the user
 * via the modal if none is stored.
 *
 * @returns {Promise<string>}
 */
async function ensureApiKey() {
    const existing = getStoredApiKey();
    if (existing) return existing;
    return promptForApiKey();
}

// ─── Gemini Request ────────────────────────────────────────────────────────

/**
 * Sends a user message to the Gemini API with venue-aware system
 * instructions derived from the live VenueContext data.
 *
 * Includes a hard 10-second request timeout via AbortController and
 * graceful fallback messages for server-side (5xx) failures.
 *
 * @param {string} userMessage  - The user's raw chat message.
 * @param {object} venueContext - The VenueContext object from app.js.
 * @returns {Promise<string>}   - The model's text response.
 * @throws {Error}              - On timeout, network failure, or API error.
 */
async function askVenueSync(userMessage, venueContext) {
    const apiKey = await ensureApiKey();

    const systemInstruction =
        'You are VenueSync, the AI coordinator for this stadium. ' +
        'Be concise, helpful, and base your answers strictly on the ' +
        'following live data: ' +
        JSON.stringify(venueContext.getContextData());

    const requestBody = {
        system_instruction: {
            parts: [{ text: systemInstruction }]
        },
        contents: [
            {
                role: 'user',
                parts: [{ text: userMessage }]
            }
        ],
        generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 256
        }
    };

    // ── 10-second hard timeout via AbortController ──────────────────────
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response;
    try {
        response = await fetch(`${GEMINI_API_ENDPOINT}?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody),
            signal: controller.signal
        });
    } catch (fetchErr) {
        // AbortError means the request timed out
        if (fetchErr.name === 'AbortError') {
            throw new Error(
                'The request to VenueSync AI timed out after 10 seconds. ' +
                'Please check your connection and try again.'
            );
        }
        // Any other network-level failure (offline, DNS, etc.)
        throw new Error(
            'Could not reach the VenueSync AI service. ' +
            'Please check your internet connection and try again.'
        );
    } finally {
        clearTimeout(timeoutId);
    }

    // ── HTTP error handling with graceful 5xx fallback ──────────────────
    if (!response.ok) {
        // Server-side errors (500, 503, etc.) — give a friendly message
        if (response.status >= 500) {
            throw new Error(
                'The VenueSync AI service is temporarily unavailable ' +
                `(server error ${response.status}). Please try again in a moment.`
            );
        }

        // Client-side errors (401, 403, 429, etc.) — surface the API detail
        const errPayload = await response.json().catch(() => ({}));
        const detail = errPayload?.error?.message || response.statusText;
        throw new Error(`Gemini API error (${response.status}): ${detail}`);
    }

    const data = await response.json();

    // Safely traverse the response structure
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
        throw new Error(
            'VenueSync AI returned an empty response. Please rephrase your question.'
        );
    }

    return text.trim();
}
