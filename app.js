/**
 * @fileoverview app.js
 *
 * Entry point for VenueSync.  Manages the live venue data model
 * (VenueContext) and binds the chat UI to the Gemini AI service.
 *
 * This file is loaded as an ES module (`type="module"` in index.html),
 * which means:
 *  - All imports are resolved before execution.
 *  - Top-level declarations are module-scoped (not global).
 *  - Named exports (`export`) are available to tests.js via static import.
 *
 * @module app
 */

import { askVenueSync } from './gemini-service.js';

// ─── VenueContext ──────────────────────────────────────────────────────────

/**
 * @typedef {Object} ContextEntry
 * @property {string} label - Human-readable label for display in the UI.
 * @property {string} value - Current live value for this data point.
 */

/**
 * VenueContext
 *
 * The single source of truth for simulated live venue state.
 *
 * In a production deployment this object would be replaced by (or hydrated
 * from) a real-time data feed (e.g., a WebSocket stream or a polling REST
 * endpoint).  For the hackathon, values are hard-coded to representative
 * defaults so the AI assistant's answers remain deterministic and grounded.
 *
 * The `getContextData()` method is the canonical serialisation interface —
 * both the DOM renderer and the Gemini system instruction call it to ensure
 * the user always sees exactly what the AI knows.
 *
 * @namespace VenueContext
 */
export const VenueContext = {
    /** Current user section within the stadium. @type {string} */
    userLocation: 'Section 112',

    /**
     * Current simulated wait times for key venue amenities.
     * @type {{ restrooms: string, foodStand: string, merchandise: string }}
     */
    waitTimes: {
        restrooms:   '5 mins',
        foodStand:   '15 mins',
        merchandise: '2 mins'
    },

    /**
     * Serialises the current venue state into a flat array of label/value
     * pairs.  This format is consumed by two independent subsystems:
     *
     * 1. **DOM renderer** — `renderVenueStatus()` iterates the array to
     *    build the Live Venue Status panel.
     * 2. **AI grounding** — `askVenueSync()` JSON-stringifies the array
     *    and inserts it into the Gemini system instruction.
     *
     * Keeping one method as the single serialisation point guarantees
     * that the UI and the AI always reflect the same state.
     *
     * @returns {ContextEntry[]} An ordered array of context entries.
     *
     * @example
     * VenueContext.getContextData();
     * // [
     * //   { label: 'Current Location', value: 'Section 112' },
     * //   { label: 'Restroom Wait',    value: '5 mins' },
     * //   …
     * // ]
     */
    getContextData() {
        return [
            { label: 'Current Location', value: this.userLocation },
            { label: 'Restroom Wait',    value: this.waitTimes.restrooms },
            { label: 'Food Stand Wait',  value: this.waitTimes.foodStand },
            { label: 'Merch Wait',       value: this.waitTimes.merchandise }
        ];
    }
};

// ─── DOM Helpers ───────────────────────────────────────────────────────────

/**
 * Renders the current {@link VenueContext} state into the
 * `#status-content` element in the Live Venue Status aside panel.
 *
 * The panel is fully cleared before each render, making the function
 * safe to call multiple times (idempotent output for the same state).
 * Each data point is rendered as a `.status-item` `<div>` containing
 * two `<span>` children — one for the label and one for the value —
 * so CSS can style them independently.
 *
 * @returns {void}  Returns early without throwing if `#status-content`
 *   is not found in the current document.
 *
 * @example
 * // Initial render on DOMContentLoaded
 * renderVenueStatus();
 *
 * // Re-render after a state update
 * VenueContext.waitTimes.restrooms = '2 mins';
 * renderVenueStatus();
 */
export function renderVenueStatus() {
    const statusContentEl = document.getElementById('status-content');
    if (!statusContentEl) return;

    /* Clear previous content before re-rendering */
    statusContentEl.innerHTML = '';

    VenueContext.getContextData().forEach(({ label, value }) => {
        const row = document.createElement('div');
        row.className = 'status-item';

        const labelEl = document.createElement('span');
        labelEl.className = 'status-label';
        labelEl.textContent = label;

        const valueEl = document.createElement('span');
        valueEl.className = 'status-value';
        valueEl.textContent = value;

        row.appendChild(labelEl);
        row.appendChild(valueEl);
        statusContentEl.appendChild(row);
    });
}

/**
 * Creates a chat bubble element and appends it to the `#chat-window`
 * scroll container, then auto-scrolls to bring the new message into view.
 *
 * The `role` parameter drives both the CSS class (for visual distinction)
 * and communicates semantic intent to the ARIA live region on
 * `#chat-window` (`aria-live="polite"`), ensuring screen readers announce
 * new messages without interrupting ongoing speech.
 *
 * @param {'user'|'bot'|'error'} role
 *   Determines the visual style of the bubble:
 *   - `'user'` — teal-bordered bubble aligned to the user's message.
 *   - `'bot'`  — grey-bordered bubble for AI responses and status.
 *   - `'error'` — red-bordered bubble for failure messages.
 * @param {string} text - The display text content of the message bubble.
 * @returns {HTMLElement|undefined}
 *   The created `<p>` element, or `undefined` if `#chat-window` is absent.
 *
 * @example
 * appendMessage('user', 'You: Where is the nearest restroom?');
 * const loadingBubble = appendMessage('bot', 'VenueSync is thinking…');
 */
export function appendMessage(role, text) {
    const chatWindow = document.getElementById('chat-window');
    if (!chatWindow) return;

    const msg = document.createElement('p');
    msg.className = `chat-message ${role}`;
    msg.textContent = text;

    chatWindow.appendChild(msg);
    chatWindow.scrollTop = chatWindow.scrollHeight;

    return msg;
}

// ─── Chat Controller ───────────────────────────────────────────────────────

/**
 * Async event handler for the `#chat-form` submit event.
 *
 * ### Execution flow
 * 1. Prevents the native form submission that would reload the page.
 * 2. Reads and validates the trimmed input value; returns early if empty.
 * 3. Renders the user's message as a `'user'` bubble and clears the input.
 * 4. Disables the input and submit button to prevent duplicate requests.
 * 5. Inserts a `'bot'` loading bubble ("VenueSync is thinking…").
 * 6. Awaits {@link askVenueSync}, which calls the Gemini SDK.
 * 7a. On success — mutates the loading bubble in-place with the AI reply.
 * 7b. On failure — mutates the loading bubble to an `'error'` bubble with
 *     the caught error's message.
 * 8. Re-enables form controls and returns focus to the input (`finally`
 *    block guarantees this even if the AI call throws).
 *
 * @param {SubmitEvent} e - The native form submit event.
 * @returns {Promise<void>}
 *
 * @example
 * // Bound in the DOMContentLoaded initialiser below:
 * chatForm.addEventListener('submit', handleChatSubmit);
 */
async function handleChatSubmit(e) {
    e.preventDefault();

    const input   = document.getElementById('chat-input');
    const sendBtn = document.querySelector('#chat-form button[type="submit"]');
    const userText = input ? input.value.trim() : '';
    if (!userText) return;

    /* ── Step 3: render user turn ───────────────────────────────────── */
    appendMessage('user', `You: ${userText}`);
    input.value = '';

    /* ── Step 4: disable controls ───────────────────────────────────── */
    input.disabled   = true;
    sendBtn.disabled = true;

    /* ── Step 5: loading indicator ──────────────────────────────────── */
    const loadingMsg = appendMessage('bot', 'VenueSync is thinking…');

    try {
        /* ── Step 6: call AI service ──────────────────────────────────── */
        const reply = await askVenueSync(userText, VenueContext);

        /* ── Step 7a: success ─────────────────────────────────────────── */
        loadingMsg.textContent = `VenueSync: ${reply}`;
        loadingMsg.className   = 'chat-message bot';
    } catch (err) {
        /* ── Step 7b: failure ─────────────────────────────────────────── */
        console.error('[VenueSync] AI request failed:', err);
        loadingMsg.textContent = `⚠ ${err.message || 'Could not reach VenueSync AI. Please try again.'}`;
        loadingMsg.className   = 'chat-message error';
    } finally {
        /* ── Step 8: always re-enable controls ────────────────────────── */
        input.disabled   = false;
        sendBtn.disabled = false;
        input.focus();
    }
}

// ─── Initialisation ────────────────────────────────────────────────────────

/**
 * Bootstraps the VenueSync application once the full DOM is available.
 *
 * Responsibilities:
 * - Populates the Live Venue Status panel via {@link renderVenueStatus}.
 * - Attaches the async submit handler to `#chat-form`.
 *
 * Using `DOMContentLoaded` (rather than `window.load`) starts the app as
 * soon as the HTML is parsed, without waiting for images or iframes.
 *
 * @listens DOMContentLoaded
 */
document.addEventListener('DOMContentLoaded', () => {
    renderVenueStatus();

    const chatForm = document.getElementById('chat-form');
    if (chatForm) {
        chatForm.addEventListener('submit', handleChatSubmit);
    }
});
