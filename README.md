# Aura Voice Assistant

This is the GitHub and Vercel version of Aura. It contains the same frontend and AI backend as the private original Site, with no original Site identity or secrets.

## Deploy to Vercel

1. Import this GitHub repository in your chosen Vercel account or team.
2. Use the project root as the Root Directory and **Other** as the Framework Preset. The repository includes `vercel.json`, which sets the build command and `public` output directory.
3. In Vercel Project Settings → Environment Variables, add `GEMINI_API_KEY` with your own Google AI Studio API key for Production (and Preview if needed). Do not put your key in GitHub. Redeploy after setting or changing the key.
4. Visit the HTTPS deployment, allow microphone access, and try a typed task, an AI question, and the orb. If Chrome speech recognition reports a network error, tap the orb again to record; tap again to finish or wait 12 seconds.

The frontend stores tasks, notes, local calendar events, email drafts, activity, and timers in the current browser. Each workspace section has typed fields and a microphone control for dictating text into its fields; Activity can be searched by text or voice. General questions use Gemini 3.5 Flash-Lite first for lower latency, with 3.8 Flash as a fallback through a Vercel Function. Both models have a free API tier with usage limits; use a free-tier AI Studio project if you do not want paid API usage. Exact response times depend on the model service and cannot be guaranteed. Voice transcription uses the server-side key too. Timed alerts require the page to remain open. Email drafts open your email app for review; they do not send automatically.

## Run locally on Windows

With Node.js 20.11 or later, open PowerShell in the project directory and run:

```powershell
npm run build
$env:GEMINI_API_KEY = "YOUR_OWN_KEY"
npm start
```

Open `http://127.0.0.1:8000`. You can omit the key for local tasks; AI chat and fallback transcription then show a configuration message. No npm dependencies are required.

## Files

- `index.html`: frontend and browser-local commands.
- `worker/index.template.js`: shared AI handler (chat and transcription).
- `api/chat.mjs`, `api/transcribe.mjs`: Vercel Functions using that handler.
- `scripts/build.mjs`: builds `public/index.html` and the handler.
- `server.mjs`: local server using the same handler.
