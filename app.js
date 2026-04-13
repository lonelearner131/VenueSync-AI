'use strict';

/**
 * app.js
 *
 * Entry point for VenueSync.
 * Manages live venue state and binds the chat UI to the Gemini service.
 *
 * Dependencies (loaded before this script in index.html):
 *   - gemini-service.js  →  askVenueSync()
 */

// ─── VenueContext ──────────────────────────────────────────────────────────

/**
 * VenueContext
 *
 * A modular object storing simulated live data for the venue.
 * In a production build this would be replaced by a real-time API feed.
 */
const VenueContext = {
    userLocation: 'Section 112',
    waitTimes: {
        restrooms: '5 mins',
        foodStand: '15 mins',
        merchandise: '2 mins'
    },

    /**
     * Returns a flat array of { label, value } pairs for rendering and
     * for injection into the Gemini system instruction.
     * @returns {{ label: string, value: string }[]}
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
 * Renders the VenueContext data into the 'Live Venue Status' aside panel.
 */
function renderVenueStatus() {
    const statusContentEl = document.getElementById('status-content');
    if (!statusContentEl) return;

    statusContentEl.innerHTML = '';

    VenueContext.getContextData().forEach(item => {
        const row = document.createElement('div');
        row.className = 'status-item';

        const labelEl = document.createElement('span');
        labelEl.className = 'status-label';
        labelEl.textContent = item.label;

        const valueEl = document.createElement('span');
        valueEl.className = 'status-value';
        valueEl.textContent = item.value;

        row.appendChild(labelEl);
        row.appendChild(valueEl);
        statusContentEl.appendChild(row);
    });
}

/**
 * Appends a chat bubble to the chat window.
 *
 * @param {'user'|'bot'|'error'} role
 * @param {string} text
 * @returns {HTMLElement} The created message element.
 */
function appendMessage(role, text) {
    const chatWindow = document.getElementById('chat-window');
    if (!chatWindow) return;

    const msg = document.createElement('p');
    msg.className = `chat-message ${role}`;
    msg.textContent = text;

    chatWindow.appendChild(msg);
    // Auto-scroll to the latest message
    chatWindow.scrollTop = chatWindow.scrollHeight;

    return msg;
}

// ─── Chat Handler ──────────────────────────────────────────────────────────

/**
 * Handles chat form submission:
 * 1. Renders the user's message immediately.
 * 2. Shows a loading indicator while awaiting the AI.
 * 3. Replaces the indicator with the AI's response (or an error message).
 *
 * @param {Event} e - The form submit event.
 */
async function handleChatSubmit(e) {
    e.preventDefault();

    const input    = document.getElementById('chat-input');
    const sendBtn  = document.querySelector('#chat-form button[type="submit"]');
    const userText = input ? input.value.trim() : '';

    if (!userText) return;

    // ── 1. Render user message and clear input ──────────────────────────
    appendMessage('user', `You: ${userText}`);
    input.value = '';

    // ── 2. Disable controls and show loading state ──────────────────────
    input.disabled  = true;
    sendBtn.disabled = true;
    const loadingMsg = appendMessage('bot', 'VenueSync is thinking…');

    // ── 3. Call the Gemini service ──────────────────────────────────────
    try {
        const reply = await askVenueSync(userText, VenueContext);
        loadingMsg.textContent = `VenueSync: ${reply}`;
        loadingMsg.className   = 'chat-message bot';
    } catch (err) {
        console.error('[VenueSync] Gemini request failed:', err);
        loadingMsg.textContent =
            `⚠ Error: ${err.message || 'Could not reach the AI service. Please try again.'}`;
        loadingMsg.className = 'chat-message error';
    } finally {
        // ── 4. Re-enable controls regardless of outcome ─────────────────
        input.disabled   = false;
        sendBtn.disabled = false;
        input.focus();
    }
}

// ─── Initialisation ────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    // Populate the Live Venue Status panel
    renderVenueStatus();

    // Bind chat form
    const chatForm = document.getElementById('chat-form');
    if (chatForm) {
        chatForm.addEventListener('submit', handleChatSubmit);
    }
});
