# Hold the Line

A private practice room for phone-line work: callers to answer, a mentor who reads your replies, a playbook, Posts for X and Loyal Fans, and now real call recordings you can play back.

Open it at **https://tee818.github.io/hold-the-line/** and add it to your home screen (Share, then Add to Home Screen on iPhone; the menu, then Install app on Android).

## What works right away

- Every screen, persona and mode from the Claude version, with the same look.
- **Record this call** on a call or a live shift. You get the audio back, plus a transcript of what callers said, what you said out loud and what you sent, on the new **Recordings** screen.
- Everything saves on your phone. **Personas & settings → Backup** makes a file you can keep or move to another device.

## What needs one setup step

The callers who answer you, the mentor and the post writer need Claude. A public website can't hold a Claude key safely, so a small Firebase function holds it for you. [SETUP.md](SETUP.md) walks through it in plain steps, with what it costs.

Until that's done, the app tells you the mentor needs setup and everything else keeps working.

## Files

- `index.html`: the app.
- `platform.js`: saving on the phone, recording, transcription, backup and the AI connection.
- `sw.js`, `manifest.webmanifest`, icons: what lets it install and open offline.
- `functions/`: the Firebase function that talks to Claude. No key lives in this repository.
