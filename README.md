# Resolution

A two-minute nightly voice check-in that keeps your New Year resolutions, so you never log anything by hand. Built for the Sarvam Year-End Hackathon.

- **Check in from the lock screen.** At 9:30 it asks how today was. You tap and talk, in Hinglish or Hindi. The words that matter turn black and become rows in your day.
- **Share a screenshot.** A payment screenshot is read and turned into a row.
- **Wake up to things ready.** A message to send, a gym slot to add, a daily limit to set. Nothing goes out without a tap.
- **Call home with something to say.** It keeps the things worth bringing up, and ends the call by ticking off the week.
- **Hear your week.** Four short lines, read aloud on Sunday.

It asks a question only when it is unsure.

## Status

The screens work with a sample week and a scripted talk. No Sarvam API is called yet. The idea, the sample data and earlier versions of the screens were made on Dec 24, 2026, before the hackathon opened. This version of the screens was made on Dec 25.

## Run it

Needs Node 22 or newer.

    npm install
    npm run dev
    npm test

## How it fits together

- `src/domain.ts`: what counts as sure, totals, and what the week has left
- `src/sample.ts`: the made-up week and talk
- `src/parts.tsx`: the one row every screen is made of
- `src/Lock.tsx`, `src/Today.tsx`, `src/Talk.tsx`, `src/Morning.tsx`, `src/Shot.tsx`, `src/Family.tsx`, `src/Recap.tsx`: one file per screen; a live session will feed Talk the same lines
- `src/styles.css`: iOS text sizes, system colours and glass

## Next

1. A small server that holds the Sarvam key and opens the live talk
2. Sarvam 105B to turn the talk into entries, and Prism to score how sure each one is
3. Document AI for screenshots, and text to speech for the week
4. A nightly Managed Agent that prepares the morning

Photos are from Pexels, listed in `src/photos/CREDITS.md`.
