'use strict';

/**
 * gemini-service.js
 *
 * Handles all communication with the Gemini REST API.
 * API keys are never hardcoded — they are read from localStorage
 * and collected via a secure UI modal if not yet stored.
 */

const GEMINI_API_ENDPOINT =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-preview:generateContent';
const LOCAL_STORAGE_KEY = 'GEMINI_API_KEY';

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
 * @param {string} userMessage  - The user's raw chat message.
 * @param {object} venueContext - The VenueContext object from app.js.
 * @returns {Promise<string>}   - The model's text response.
 * @throws {Error}              - On network failure or non-OK HTTP status.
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

    const response = await fetch(`${GEMINI_API_ENDPOINT}?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        const detail = errPayload?.error?.message || response.statusText;
        throw new Error(`Gemini API error (${response.status}): ${detail}`);
    }

    const data = await response.json();

    // Safely traverse the response structure
    const text =
        data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
        throw new Error('Gemini returned an empty or unexpected response.');
    }

    return text.trim();
}
