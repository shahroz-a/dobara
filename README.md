# Dobara

*Dobara* means "again". It helps you learn the language wherever you are, from what the people around you really say: your landlord, a neighbour, a friend, your family.

**Try it:** https://dobara.shahroz.workers.dev

**Watch the demo:** https://dobara.shahroz.workers.dev/demo

Built for the Sarvam Year-End Hackathon, in the **Learn a New Skill** track.

## Why

Move from Delhi to Bengaluru and your landlord speaks Kannada. Move to Pune and it's Marathi. You catch a word or two, nod, and miss that there's no water tomorrow. It's the same with a friend's Tamil, or your own mother's language. A translator tells you once, and tomorrow you're lost again. A language app teaches strangers' sentences in a stranger's voice. The best lesson is what was just said to you, by someone you'll meet again, and it has to come back until it stays.

## How it works

1. **Bring what they said.** Three ways:
   - Add a voice note. On Android, share it straight from WhatsApp.
   - **Record live:** leave it open while someone talks, once they say it's fine. Each sentence shows up in English as they finish it, and you can tap a word while they go on.
   - **Paste text:** a message you got, in its own script or typed in Latin letters, is read out loud. Or write in your own language and hear it in theirs.
2. **Tap a word.** You hear that moment of *their* recording again, as said or slowly, with what it means there. Read it in Latin letters or in their script.
3. **Learn it in cards.** Five new words at a time, each in the voice that said it. Swipe through them once to meet them. Then they come back with the meaning hidden: swipe right if you know it, left if you don't. Left shows you what it means, and the card comes round again. After the words come the whole sentences they were said in, and then you say one yourself.
4. **Hear it without the English.** Once you know every word in a note, play it again with the translation hidden. That's the moment it was for.
5. **Come back to it.** Each word returns just before you'd forget it: the next day, then after 3, 7, 16, 35 and 80 days, as long as you still know it. Miss one and it's back tomorrow. Everything you've learned is in one list, to revise whenever you like.
6. **Say something back.** Pick one of three replies that suit who's speaking, or write your own in any language. Hear it, say it, and find out whether they'd understand you. If not, you see which word to fix, and tapping it says it again. Then send it in your own voice, back to WhatsApp.

There are no points, streaks or cartoon characters. The only number is how many of the words you've really heard are now yours.

## Sarvam products used

| Model | Job |
| --- | --- |
| **Saaras v4** | Finds the language, writes the words down, and times each one, which is what makes a word tappable. It also hears your reply, and every sentence while it keeps listening. |
| **Sarvam 105B** | Explains each word as it is used in that sentence, puts the sentences in English, and writes replies a learner can say. It also finds out which language a pasted message is in. |
| **Bulbul** | Says a reply so you know how it sounds, and reads pasted text, in 11 languages. |
| **Prism** | Decides whether they'd understand what you said, and which words didn't come through. |
| **Transliterate** | Writes what it heard you say in Latin letters, so you can read your own slip. |

Voice notes can be in any language Saaras hears, 23 in all. No voice note at hand? There is a sample in 10 languages, from a landlord in Kannada to a friend in Tamil, read by Bulbul and marked as a computer voice.

## Privacy

Recordings and what you've learned stay on your phone, in the browser's own storage. To learn from a note, its sound goes through our server to Sarvam and comes back as words. Our server keeps no sound and no words. While it keeps listening, silence is dropped on the phone, and a sentence is sent only after someone has spoken.

## Run it

You need Node 22 or newer, and a Sarvam API key from [Indus](https://indus.sarvam.ai/key-management).

```sh
git clone https://github.com/shahroz-a/dobara
cd dobara
npm install
echo "SARVAM_API_KEY=your-key" > .dev.vars
npm run build
npm run server
```

Then open http://localhost:8787. `.dev.vars` is ignored by git, so the key stays on your computer.

**Without a key:** run `npm run stand-in` in a second terminal. It is a pretend Sarvam with made-up answers. Put `SARVAM_API_KEY=any` and `SARVAM_URL=http://localhost:8790` in `.dev.vars`.

**Put it online:** import the repository in Cloudflare under Workers & Pages, then add `SARVAM_API_KEY` as a secret under Settings, Variables and Secrets. Every push to `main` goes online by itself.

**Tests:** `npm test`.

## Where things are

- `src/` the front page (`Landing.tsx`, at `/`) and the app (`App.tsx`, at `/app`): React, no UI library. `live.ts` cuts an open microphone into sentences. `audio.ts` opens any phone recording, WhatsApp's Opus included, and plays single words from it.
- `worker/` the server: `sarvam.ts` talks to Sarvam, `learn.ts` holds the prompts and checks what comes back.

## Limits

Notes up to 2 minutes. Not yet tried on many dialects. The romanised spelling is a guide, not a standard.
