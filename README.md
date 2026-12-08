# Yimm Phonics

**English** | [繁體中文](README.zh-TW.md)

Yimm Phonics is a small English learning game for young children in Taiwan. It teaches phonics (the sounds of letters and letter combinations) and everyday English words. All instructions are in Traditional Chinese with Zhuyin (Bopomofo), so a child who cannot read yet can still play on their own. It is designed for a tablet (iPad) and also works on a computer or phone browser.

Live site: <https://phonics.yimmhub.com>

## What a child does

1. **Picks their profile.** Each child has an animal avatar that they can dress up with items bought in the shop.
2. **Completes today's quest.** The home screen shows three activities. Clearing one round of each fills the progress bar and unlocks a daily treasure chest with bonus coins.
3. **Earns coins and stars.** Correct answers on the first try earn coins and stars. Coins buy hats, accessories and other items for the avatar.
4. **Takes a break.** After a set number of rounds, the game reminds the child to rest.

## Activities

| Activity | What it practises | How it works |
|---|---|---|
| 🔤 **Phonics** | Letter sounds | 12 units, 53 letters and letter combinations (s, a, t, p … sh, ch, magic e, ai, ee …), 114 practice words. Two mini-games: **Bubble Pop**, where the child hears a sound and pops the bubble with the matching letter, and **Spelling Blocks**, where the child sees a picture, hears a word and builds it letter by letter. Each letter is sounded out as it is placed. |
| 👂 **Listen & Choose** | Listening | The game says an English word; the child picks it from three written words. |
| 📖 **Words** | Vocabulary | Optional study cards (English, phonetics, audio, Chinese meaning with Zhuyin), then questions: see the English word, pick the Chinese meaning. |
| 💬 **Sentences** | Sentence patterns | 34 patterns, 265 sentences (greetings, "What's this?", classroom English, "How much is it?", the weather, "What did you do yesterday?", "Can I …?" …). Each sentence has a picture, a Chinese translation with Zhuyin, and a natural-sounding recording. Grades 1-2 play **Listen & Pick** (hear a sentence, pick the picture) and **Sentence Blocks** (put the words in order). Grades 3-4 and 5-6 add **Fill in the Blank** (pick the right word form: *do / does*, *bigger / biggest*, *went / go*) and **Pick the Answer** (hear a question, pick the reply that matches the picture). Every sentence missed on the first try goes into the **Mistake Book** 📕 for a review round; answering it right the first time takes it out. |
| 🌟 **Test Practice** | Words the parent chooses | The parent types in the words being taught at school this week (with an optional Chinese meaning). The game builds rounds from just those words. |
| 📕 **Mistakes Book** | Review | Every word answered wrongly is collected here and asked again in the same question type until the child gets it right. |

Wrong answers never punish the child: the item shakes, the sound is replayed, and they try again. Correct answers get spoken praise.

## Grade levels

Parents choose a grade level for each child in the settings: **Grades 1-2**, **Grades 3-4** or **Grades 5-6** (the default is Grades 1-2). The level decides which content is offered. Levels are cumulative: a higher level also includes the lower levels' content as review. Changing the level never removes stars, coins or the Mistakes Book.

| Level | Phonics units | Word themes | Sentence patterns |
|---|---|---|---|
| Grades 1-2 | Units 1–7: the 26 letter sounds, short vowels, CVC words (cat, pig, sun) | 22 themes, about 220 everyday words: numbers, colours, family, body, animals, fruit, food, school things, clothes, weather, feelings … | 10: greetings, What's this?, colours, How many?, How are you?, I like …, This is my …, How old are you?, classroom English, Let's … |
| Grades 3-4 | Units 8–10: sh / ch / th / ng, magic e (a_e, i_e …), vowel teams (ai, ee, oa …) | 25 more themes, about 460 words in total: meals, days, months, places, sports, jobs, question words … | 13 more: Do you like?, Can you?, Where is?, Who is?, What time?, I have / she has, I want …, the weather, What are these?, How much?, Whose is it?, What's wrong?, How do you go to school? |
| Grades 5-6 | Units 11–12: ar / ur / or / er, ow / oi, air / ear | 79 more themes, about 1,180 words in total: abstract and function words (a, the, of), plus the whole second level of the basic word list (600 words: more jobs, places, feelings, time words, linking words …), and the full 5,000-word list | 11 more: present continuous, there is / there are, past tense, comparatives, jobs, Where are you going?, Did you …?, be going to, should / shouldn't, superlatives, Can I …? |

Within the child's own level, phonics units unlock in order. Units from lower levels are always open, so a child who starts at Grades 3-4 does not have to finish the Grades 1-2 units first.

## Word list

- About 5,000 words: about 350 hand-picked words for children first, then the most frequent English words. It covers Taiwan's basic 1,200-word list for primary and junior high school (levels 1 and 2, 600 words each; the level 2 list follows the one published by Donglong Elementary School, Pingtung) and is grouped into themes (numbers, colours, family, body, animals, food, school, weather, feelings, and more).
- The Chinese meaning of every word has been checked by hand and is shown with Zhuyin. Zhuyin readings (characters with several readings, neutral tones) follow the Ministry of Education Concise Mandarin Dictionary (國語辭典簡編本), falling back to the Revised Mandarin Chinese Dictionary for words it does not list.
- 618 words have a real photo; most others use an emoji picture.

## For parents

Settings are behind the ⚙️ button. You must **press and hold** it, so a child does not open it by accident. There you can:

- Adjust the in-game volume.
- Choose each child's grade level (see above).
- Choose how many rounds before a rest reminder (3, 5, 8, 10, 15, or off).
- Add or remove children.
- Enter the word list for **Test Practice**.
- See each child's detailed progress.
- Back up progress to a file, or restore it.
- See the source and licence of every photo.

There is also a ⛶ **full-screen** button next to ⚙️. It works on iPad and in desktop browsers. iPhone Safari does not support full screen for web pages, so the button is hidden there; use **Share → Add to Home Screen** instead.

## How progress is saved

- Progress is always saved in the browser.
- When the game is served from a computer (`pnpm dev` / `pnpm preview`), progress is also written to `saves/progress.json` on that computer. If the browser data is cleared, the game restores it from that file. Several devices can share the same file: each save has a version number, and if another device saved first, the two copies are merged instead of one overwriting the other.
- A copy of the previous day's file is kept as `saves/progress-YYYY-MM-DD.json`.
- On a static host (for example GitHub Pages) there is no save file; the game detects this and reminds the parent to download a backup.

## Running it

Requirements: Node.js and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5183, also reachable from other devices on the same Wi-Fi
pnpm build      # type-check and build into dist/
pnpm preview    # serve the built version
```

To play on an iPad at home, run `pnpm dev` on the computer and open `http://<computer's IP>:5183` on the iPad.

### Public site (phonics.yimmhub.com)

The public site runs inside WSL and is reached through a Cloudflare Tunnel, the same way as the other Yimm projects:

- Cloudflare Public Hostname: `phonics.yimmhub.com` → `HTTP` → `localhost:5184`
- `deploy/wsl-setup.sh` pulls the latest code, builds it and runs `vite preview` on `127.0.0.1:5184` as the systemd user service `yimmphonics.service`.
- To update after pushing changes, run the following from Windows:

  ```bash
  wsl -e bash -lic "bash ~/projects/YimmPhonics/deploy/wsl-setup.sh"
  ```

- The public site keeps its own save file in WSL (`~/yimmphonics/saves`), separate from the home computer's `saves/`. It has no login, so anyone with the link can play and change that save file.

## Project layout

```
src/
  App.tsx            screens and navigation (home, today's quest, rounds, results)
  screens/           profile picker and parent settings, word sets, word rounds, sentences, shop
  games/             Bubble Pop and Spelling Blocks
  lib/               audio, quiz generation, coins and shop, saving and syncing
  data/              phonics units, 5,000-word list, photo list and credits
public/
  audio/             letter sounds, word audio, sentence recordings, Chinese voice prompts
  images/words/      word photos
  emoji/             Fluent Emoji pictures used in the game
scripts/             tools that generate the word list, sentences, audio, photos and emoji
                     (sentences.txt is the hand-written sentence list; build-sentences.mjs turns it into data,
                      gen-sentence-audio.py records it with Kokoro)
deploy/              WSL deployment script for the public site
```

## Credits and licences

See [CREDITS.md](CREDITS.md) for details (in Chinese). In short:

- **Letter sounds:** Freesound "English Phonemes" by margo_heston, **CC BY-NC 4.0 (non-commercial)**. If the game is ever sold or shows ads, these files must be replaced.
- **Word list:** ECDICT (MIT).
- **Photos:** Wikimedia Commons and Openverse (public domain, CC0, CC BY, CC BY-SA). Each photo's author and licence are listed in the game.
- **Emoji pictures:** Microsoft Fluent Emoji (MIT).
- **Sentence recordings:** generated with the open-source Kokoro text-to-speech model (Apache 2.0, voice "af_heart"), run locally.
- The words in the phonics units and the Chinese voice prompts are temporary recordings made with Windows text-to-speech. Words in the 5,000-word list are read aloud by the device's built-in speech synthesis.
