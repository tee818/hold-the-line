# Connecting the mentor (one time)

The app is public on GitHub Pages, so the Claude key can't live in it. Instead a tiny Firebase function keeps the key as a secret and answers only when the app sends your passcode.

This sits in its own corner of your Firebase project (its own "codebase"), so deploying it doesn't touch Bloodink's functions.

## What it costs

- **Firebase:** Cloud Functions need the **Blaze** (pay as you go) plan, which asks for a card. Blaze includes a free amount every month: 2 million function calls, 400,000 GB-seconds and 200,000 CPU-seconds of run time, and 5 GB of data out. One person practicing stays far inside that, so this part should cost $0 or a few cents. (firebase.google.com/pricing)
- **Secret Manager** (where the key is kept): 6 secret versions and 10,000 reads a month are free. This uses 2 secrets. (cloud.google.com/secret-manager/pricing)
- **Claude API:** paid separately from your Claude subscription, through an Anthropic Console account with credits. The function uses Claude Opus 5.5 at $4 per million tokens in and $20 per million out. My estimate is roughly 1 to 6 cents per reply, depending on how long the call is. You can set a monthly spending limit in the Console.

Tip: in Google Cloud Billing you can add a budget alert (say $5) so nothing surprises you.

## Steps

1. **Get a Claude API key.** Sign in at console.anthropic.com, add credits under Billing, then make a key under API Keys. Copy it somewhere safe for a minute. Never paste it into the app, GitHub or a chat.
2. **Upgrade Firebase.** In the Firebase console, open your project, click the plan name at the bottom left and choose Blaze.
3. **Install the tools** on a computer (once): install Node.js 22 from nodejs.org, then in a terminal run
   ```
   npm install -g firebase-tools
   firebase login
   ```
4. **Get this repository** on that computer:
   ```
   git clone https://github.com/tee818/hold-the-line.git
   cd hold-the-line/functions
   npm install
   cd ..
   ```
5. **Store the two secrets.** Run each line, and paste the value when it asks:
   ```
   firebase functions:secrets:set ANTHROPIC_API_KEY --project YOUR-PROJECT-ID
   firebase functions:secrets:set HTL_PASSCODE --project YOUR-PROJECT-ID
   ```
   The passcode is anything long you make up (a sentence works). It keeps strangers from spending your credits.
6. **Deploy only this function:**
   ```
   firebase deploy --only functions:hold-the-line --project YOUR-PROJECT-ID
   ```
   If it asks how long to keep old container images, choosing a day or so keeps storage free. When it finishes it prints a **Function URL** ending in `holdtheline-...run.app` (or `.../holdTheLine`). Copy it.
7. **Connect the app.** In Hold the Line open **Personas & settings → AI connection**, paste the Function URL and your passcode, and press **Save and test**. When it says connected, callers and the mentor are live.

The passcode is saved only on that phone. On a new phone, enter it again.

## If something goes wrong

- **"The passcode doesn't match the one in Firebase":** the passcode in the app and the HTL_PASSCODE secret differ. Set the secret again and redeploy (steps 5 and 6).
- **"Couldn't reach that address":** the Function URL was cut off when copied. Copy it again from the deploy output or the Firebase console (Functions).
- **Connected, but callers and the mentor don't answer:** the test only checks the passcode. Most often the Anthropic Console is out of credits or the key was deleted. The function's log in the Firebase console (Functions, then Logs) shows the reason.
- To switch everything off, delete the function in the Firebase console (Functions), or remove the key in the Anthropic Console.
