# Resolution

A two-minute nightly voice check-in that keeps your New Year resolutions, so you never log anything by hand. Built for the Sarvam Year-End Hackathon.

- **Check in at 9:30.** It asks how today was. You tap and talk, in Hinglish or Hindi. The words that matter turn black and become rows in your day.
- **Share a screenshot.** A payment screenshot is read and turned into a row.
- **Wake up to things ready.** A message to send, a gym slot to add, a daily limit to set. Nothing goes out without a tap.
- **Call home with something to say.** It keeps the things worth bringing up, and ends the call by ticking off the week.
- **Hear your week.** Four short lines, read aloud on Sunday.

It asks a question only when it is unsure.

## Status

The talk is live: your voice goes to Sarvam, and Sarvam answers. Everything around it (the week, the screenshot, the morning, the call) is still a sample. The whole talk has been run against a stand-in for Sarvam, and not yet against the real service.

The lock screen here is a picture of the idea. On an iPhone, a web app's notification opens the app when tapped. We haven't confirmed that it can also show buttons, so approving the morning from the lock screen may need a native app.

The idea, the sample data and earlier versions of the screens were made on Dec 24, 2026, before the hackathon opened. These screens and the live talk were made from Dec 25.

## How a talk works

1. The phone sends sound to a small server on Cloudflare. The server holds the Sarvam key; the page never sees it.
2. **Saaras** turns speech into text while you talk.
3. **Sarvam 105B** turns the text into notes and one short reply. If you correct yourself, it takes the old note back.
4. **Prism** scores how sure each note is. Below 80 percent, the app asks instead of guessing.
5. **Bulbul** speaks the reply.

A talk ends after three minutes at most. The server allows 40 talks a day in total and 12 from one place, and only from its own page. It keeps no sound and no text.

## Run it

Needs Node 22 or newer.

    npm install
    npm run dev        # the screens, with the scripted talk
    npm test

To try the live talk on a computer without a key or credits:

    printf 'SARVAM_API_KEY=stand-in\nSARVAM_URL=http://localhost:8790\n' > .dev.vars
    npm run stand-in
    npm run build && npm run server
    node tools/try.mjs  # has one whole talk and prints it

With a real key, put `SARVAM_API_KEY=...` alone in `.dev.vars`. Git ignores that file.

## Put it online

Every push to `main` tests, builds and deploys. It needs two repository secrets, under Settings, Secrets and variables, Actions:

- `CLOUDFLARE_API_TOKEN`: a token made from Cloudflare's "Edit Cloudflare Workers" template
- `SARVAM_API_KEY`: from the Sarvam dashboard

`CLOUDFLARE_ACCOUNT_ID` is only needed when the token reaches more than one account. `VOICE_MODEL` and `VOICE_SPEAKER` can be set on the Worker to use another voice.

## How it fits together

- `src/domain.ts`: what counts as sure, totals, and what the week has left
- `src/protocol.ts`: the messages between the phone and the server
- `src/live.ts`, `public/mic.js`: the microphone, the voice, and the line to the server
- `src/Talk.tsx`: one talk screen, fed by the live talk or the scripted one
- `worker/talk.ts`: one check-in from hello to good night
- `worker/sarvam.ts`, `worker/notes.ts`: the four Sarvam calls, and making sure of what comes back
- `src/sample.ts`: the made-up week and talk
- `src/parts.tsx`, `src/styles.css`: the row every screen is made of, iOS text sizes, system colours and glass

## Next

1. Your own week in place of the sample one
2. Document AI for screenshots, and the week read aloud
3. A nightly Managed Agent that prepares the morning

Photos are from Pexels, listed in `src/photos/CREDITS.md`.
