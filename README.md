# Hold the Line

A private practice room for phone-line work: callers to answer, a mentor who reads your replies, a playbook, Posts for X and Loyal Fans, and now real call recordings you can play back.

Open it at **https://tee818.github.io/hold-the-line/** and add it to your home screen (Share, then Add to Home Screen on iPhone; the menu, then Install app on Android).

## What works right away

- Every screen, persona and mode from the Claude version, with the same look.
- **Record this call** on a call or a live shift. You get the audio back, plus a transcript of what callers said, what you said out loud and what you sent, on the new **Recordings** screen.
- **Speak it** into any box: tap a box and a mic button appears under it. Your words type into the box as you talk. If the browser can't do speech typing, the app tells you why, and your keyboard's own mic still works.
- **Copy** buttons on every mentor reply, every line she suggests, captions and transcripts. All the words in the app can also be pressed and held to select.
- Everything saves on your phone. **Personas & settings → Backup** makes a file you can keep or move to another device.

## What needs one setup step

The callers who answer you, the mentor and the post writer need an AI model. They use your own keys the way Bloodink does (OpenRouter, plus Azure, Featherless or Tinker if you like), typed into **Personas & settings → AI connection** and kept on your phone only. [SETUP.md](SETUP.md) has the steps.

With a model marked "sees pictures", you can **Add a picture** in the mentor chat (a screenshot of a sub's message, say) and **Add the photo** in Check my post, and she reads them.

Until that's done, the app tells you the mentor needs setup and everything else keeps working.

## Files

- `index.html`: the app.
- `platform.js`: saving on the phone, recording, transcription, backup and the AI connection (Bloodink's providers and models).
- `sw.js`, `manifest.webmanifest`, icons: what lets it install and open offline.

No key lives in this repository.
