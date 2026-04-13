# VenueSync AI

> **Live venue navigation assistant powered by Gemini AI — built entirely with Vanilla JavaScript, semantic HTML5, and CSS.**

---

## Table of Contents

1. [Overview](#overview)
2. [Repository Size Compliance](#repository-size-compliance)
3. [Architecture](#architecture)
4. [Accessibility (WCAG)](#accessibility-wcag)
5. [Getting Started](#getting-started)
6. [How the Secure API Key Modal Works](#how-the-secure-api-key-modal-works)
7. [Running the Test Suite](#running-the-test-suite)
8. [File Structure](#file-structure)

---

## Overview

VenueSync is a real-time stadium navigation assistant that gives attendees instant answers about wait times, concessions, restrooms, and their current location — all powered by a Gemini AI model grounded in live venue context data.

---

## Repository Size Compliance

This project was built under a strict **< 1 MB repository constraint** for the hackathon.

| Rule | Implementation |
|---|---|
| No `node_modules` | Zero npm dependencies. Nothing to install. |
| No build tools | No Webpack, Vite, Rollup, or Babel. Files are served as-is. |
| No frameworks | No React, Vue, or Angular. Pure browser APIs only. |
| No CDN bloat | Zero external script or stylesheet tags in HTML. |
| Strict `.gitignore` | Blocks `node_modules/`, `.env`, `.DS_Store`, OS cruft, and IDE folders. |

Run `git count-objects -vH` at any time to verify the true repository size remains well under the limit.

---

## Architecture

The application is split into three focused, single-responsibility modules:

```
index.html          ← Semantic structure & entry point
styles.css          ← Design system, layout, and component styles
gemini-service.js   ← API key management + Gemini REST client
app.js              ← VenueContext data model + DOM rendering + chat controller
tests.js            ← Zero-dependency in-browser test suite
```

### Data Flow

```
User types message
      ↓
handleChatSubmit() in app.js
      ↓
askVenueSync(userMessage, VenueContext) in gemini-service.js
      ↓
ensureApiKey() → reads localStorage (or triggers modal)
      ↓
fetch() to Gemini REST API with 10s AbortController timeout
      ↓
Response text appended to chat window DOM
```

### `VenueContext` Object

`VenueContext` is the single source of truth for simulated live venue data. It exposes a `getContextData()` method that returns a flat `[{ label, value }]` array used both for DOM rendering and for constructing the Gemini system instruction — ensuring the AI's answers are strictly grounded in the same data the user sees on screen.

---

## Accessibility (WCAG)

VenueSync targets **WCAG 2.1 AA** compliance throughout:

| Feature | Implementation |
|---|---|
| **Landmarks** | `<header>`, `<main>`, `<aside>`, `<section>` provide full landmark navigation for screen readers |
| **Heading hierarchy** | Single `<h1>` in the header; `<h2>` headings in each panel — no skipped levels |
| **ARIA labels** | All interactive elements carry explicit `aria-label` attributes |
| **ARIA live regions** | `aria-live="polite"` on the chat window and status panel; `aria-live="assertive"` on the modal error message |
| **ARIA dialog** | The API-key modal uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `aria-describedby` |
| **Focus management** | The modal input receives focus automatically on open; controls return focus after AI response |
| **High contrast** | Pure `#000000` background, `#ffffff` text, `#00ffcc` accents — exceeds 7:1 contrast ratio |
| **Keyboard navigation** | All interactions are fully operable via keyboard alone |
| **Disabled state** | Input and submit button are visually and semantically disabled during AI loading |

---

## Getting Started

No installation is required.

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd VenueSync-AI
   ```

2. **Open `index.html` in any modern browser**
   ```bash
   # macOS / Linux
   open index.html

   # Windows
   start index.html
   ```
   > There is no dev server, no build step, and nothing to install.

3. **Enter your Gemini API Key** when the modal appears (see below).

4. **Start chatting** — ask about restrooms, food stands, wait times, or your location.

---

## How the Secure API Key Modal Works

**No API key is ever hardcoded in the source code.**

On the first visit (or after clearing site data), VenueSync detects that no key is stored and displays a secure modal dialog:

1. The modal prompts you to paste your Gemini API key.
2. The input field uses `type="password"` — the key is masked on screen.
3. On submission, the key is saved to **`localStorage`** in your browser under the key `GEMINI_API_KEY`.
4. The key travels from your browser **directly to Google's API** in each `fetch` request — it is never proxied, logged, or sent to any third-party server.
5. The modal will not appear again in the same browser profile. To reset, open DevTools → Application → Local Storage → delete `GEMINI_API_KEY`.

> **For hackathon evaluators**: Simply paste your key when prompted. The modal is fully keyboard-accessible and screen-reader-friendly.

---

## Running the Test Suite

VenueSync ships with an in-browser, zero-dependency test suite in `tests.js`.

To run:

1. Open `index.html` in a browser.
2. Open **DevTools → Console** (`F12` or `Cmd+Option+I`).
3. The test suite runs automatically on page load and prints a full report:

```
📋 Suite: VenueContext — Initialization & Data Integrity
  ✅ PASS — VenueContext is defined
  ✅ PASS — userLocation defaults to Section 112
  ...

📋 Suite: API Key Storage — localStorage Safety
  ✅ PASS — localStorage returns null when key is absent
  ✅ PASS — saveApiKey trims whitespace before storing
  ...

══════════════════════════════════
🏆 VenueSync Test Results
   Passed : 16 / 16
   Status : ✅ ALL TESTS PASSED
══════════════════════════════════
```

---

## File Structure

```
VenueSync-AI/
├── index.html          ← Accessible semantic HTML5 shell
├── styles.css          ← Vanilla CSS design system (dark mode, high contrast)
├── gemini-service.js   ← API key modal + Gemini fetch client
├── app.js              ← VenueContext + chat controller + DOM renderer
├── tests.js            ← Zero-dependency in-browser test suite
├── .gitignore          ← Strict exclusions (no env, no OS files, no deps)
└── README.md           ← This file
```

---

*Built for the hackathon using only browser-native APIs. No `npm install` required.*
