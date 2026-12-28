# Dobara

*Dobara* means "again". It teaches you your family's language from the voice notes they already send you.

**Try it:** https://resolution.shahroz.workers.dev

Built for the Sarvam Year-End Hackathon, in the **Learn a New Skill** track.

## Why

Many of us follow what our parents or grandparents say, but can't answer in their language. Language apps teach strangers' sentences in a stranger's voice. The best lesson is already in your WhatsApp: the people you want to talk to, saying what they really say to you.

## How it works

1. **Add a voice note.** Pick the file, record one, or on Android share it straight from WhatsApp.
2. **Tap a word.** You hear that moment of *their* recording again, as said or slowly, with what it means there. Read it in Latin letters or in their script.
3. **Say something back.** Pick one of three replies, or write your own in any language. Hear it, say it, and find out whether they'd understand you. If not, you see which word to fix, and tapping it says it again.
4. **Send it in your own voice,** back to WhatsApp.

Words you keep wait on the first screen with the meaning hidden, each still in the voice that said it.

## What each Sarvam model does

| Model | Job |
| --- | --- |
| **Saaras v4** | Finds the language, writes the words down, and times each one, which is what makes a word tappable. It also hears your reply. |
| **Sarvam 105B** | Groups the words into units that mean something, explains each in context, and writes replies a learner can say. |
| **Bulbul** | Says a reply so you know how it sounds, in 11 languages. |
| **Prism** | Decides whether your family would understand what you said, and which words didn't come through. |
| **Transliterate** | Writes what it heard you say in Latin letters, so you can read your own slip. |

Voice notes can be in any language Saaras hears, 23 in all. No voice note at hand? The first screen has a sample in 10 languages, read by Bulbul and marked as a computer voice.

## Privacy

Recordings stay on your phone, in the browser's own storage. To learn from a note, its sound goes through our server to Sarvam and comes back as words. Our server keeps no sound and no words.

## Run it

```sh
npm install
npm run build
npm run stand-in   # a pretend Sarvam, in one terminal
npm run server     # the app, in another
```

For the real thing, put your key in `.dev.vars` as `SARVAM_API_KEY=…` and leave `SARVAM_URL` out. For the stand-in, use any key and `SARVAM_URL=http://localhost:8790`.

`npm test` runs the tests. Every push to `main` goes online through Cloudflare Workers.

## Where things are

- `src/` the app: React, no UI library. `audio.ts` opens any phone recording, WhatsApp's Opus included, and plays single words from it.
- `worker/` the server: `sarvam.ts` talks to Sarvam, `learn.ts` holds the prompts and checks what comes back.

## Limits

Notes up to 2 minutes. Not yet tried on many dialects. The romanised spelling is a guide, not a standard.
