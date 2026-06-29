# Promptly Extension v2 (Multi-LLM In-Page Optimizer)

This build runs as an in-page assistant on supported LLM websites and talks to Promptly backend with Supabase login.

Current behavior:
- No popup flow.
- Detects supported LLM page and prompt composer.
- Floating Promptly `P` button appears at the prompt box top-right.
- Hovering `P` reveals a `Prompt Library` quick action.
- On click, runs:
  0. If the on-page prompt box is empty, opens Promptly panel so user can enter prompt there
  1. Promptly sign-in if not authenticated (email/password or Google OAuth via Supabase)
  2. backend session create
  3. questionnaire generation
  4. one-question-at-a-time Q&A UI
  5. optimize prompt
- Shows final optimized prompt with:
  - `Copy`
  - `Apply` (writes into the LLM composer)
- Prompt Library loads previous optimized prompts from backend history.
- Clicking a history row opens a preview with explicit `Apply`.
- Does not auto-submit.

## Supported LLM Sites

- ChatGPT (`chatgpt.com`, `chat.openai.com`)
- Claude (`claude.ai`)
- Gemini (`gemini.google.com`)
- Grok (`grok.com`, `x.com/i/grok*`)
- Perplexity (`perplexity.ai`, `www.perplexity.ai`)
- DeepSeek (`*.deepseek.com`)

## Backend Connection

Extension is configured to use:
- `https://promptly-backend-464349769376.asia-south1.run.app`

Backend endpoints used:
- `POST /sessions`
- `GET /sessions`
- `POST /engine/{session_id}/questionnaire`
- `POST /engine/{session_id}/answers`
- `POST /engine/{session_id}/optimize`
- `GET /sessions/{session_id}/result`

## Auth Architecture

- Background service worker owns Promptly auth/session state.
- Manual sign-in uses Supabase password token endpoint from the background worker.
- Google OAuth is launched via `chrome.identity.launchWebAuthFlow`.
- Full Supabase session is stored in `chrome.storage.local` and refreshed silently before expiry.
- Content script and popup ask the background worker for a valid access token instead of reading raw token storage.
- Supabase email/password provider must be enabled for manual login.
- Extension-side manual login requires a valid Supabase anon key in `src/background/background.js`.

## OAuth Redirect Setup (Required)

If Google OAuth opens the Promptly web app instead of returning to the extension, Supabase redirect URLs are misconfigured.

1. Open `chrome://extensions` and copy your extension ID.
2. In Supabase (`ppqwsthlwmsmwmysixyv`) go to `Authentication -> URL Configuration`.
3. Add these Redirect URLs:
   - `https://<EXTENSION_ID>.chromiumapp.org/supabase-callback`
   - `https://<EXTENSION_ID>.chromiumapp.org/provider_cb`
   - `https://*.chromiumapp.org/*` (for local dev/profile changes)
4. Keep Google provider callback in Google Console pointed to Supabase:
   - `https://ppqwsthlwmsmwmysixyv.supabase.co/auth/v1/callback`

If redirect allowlist is incorrect, extension auth now returns `AUTH_REDIRECT_MISMATCH` with setup guidance in the panel.

Message types:
- `PROMPTLY_AUTH_GET_TOKEN`
- `PROMPTLY_AUTH_LOGIN`
- `PROMPTLY_AUTH_LOGIN_PASSWORD`
- `PROMPTLY_AUTH_LOGOUT`
- `PROMPTLY_BACKEND_REQUEST`

## Load Unpacked

1. Open `chrome://extensions`
2. Enable Developer Mode
3. Click `Load unpacked`
4. Select `promptly-extension`
5. Ensure backend is reachable at `https://promptly-backend-464349769376.asia-south1.run.app`
6. Open any supported LLM site and test

## Quick Test

1. Type prompt in LLM input.
2. Click floating `P`.
   - If the input is empty, enter prompt in Promptly panel and continue.
3. Sign in with email/password or continue with Google when prompted.
4. Answer questionnaire questions one by one.
5. Click `Optimize`.
6. Verify optimized prompt appears.
7. Click `Copy` or `Apply`.

## Notes

- If backend is not running/reachable, panel shows network error.
- Session should persist across browser restarts until logout or refresh-token invalidation.
- Backend 401 now forces one silent session refresh attempt before re-login is required.
- If an LLM site changes DOM selectors, update selectors in `src/content/content.js`.
- Prompt Library requires authentication because history is user-scoped.
