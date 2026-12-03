---
name: saas-promo
description: Make a kinetic SaaS, startup, product or developer promo video (1080p60 MP4) in one fast motion-design style, as an ~11-second teaser or a ~50-second cut with one chapter per product or project, cut on the beat of the user's own song. Glyph flashes, a typed word inside a 3D swirl of screenshots, a bento wall, a gradient orb revealing the headline, and a glitch into a long-exposure flower with "From … / To …". Chapters can instead show an app in a browser, phones, a terminal, a carousel or a video player, or a quote, services, skills, a commit heatmap or a timeline, with six themes, effects and an end card. Drawn in code, in English or Khmer. Use it whenever the user wants a SaaS promo, product or app teaser, a developer or portfolio promo, a 30-60 s promo set to a song, a startup launch video, a website or UI showcase, an agency teaser, a promo "like this template" or like "skill 1", a Khmer version of one, or types /saas-promo, even if they only hand over a few screenshots and a headline.
---

# SaaS promo (template: "skill 1")

This skill makes one finished promo from one config file, `promo.json`: the classic ~11 s cut, or a ~50 s long cut when `promo.json` has `chapters`. A canvas scene draws every frame in headless Chrome. There is no stock footage, AI video or template service:
- **Picture:** the user's own screenshots, app UI, designs or video stills. Built-in UI cards fill any gaps.
- **Words:** the user's own texts.
- **Sound:** an effect on every cue, plus an original synth bed or the user's own track.

The structure is fixed and copies the pacing of the reference reel `skill 1 .MP4` (a TikTok SaaS-agency reel). Only the techniques are copied, never its footage, words, branding or watermark.

| Time | Scene |
|---|---|
| 0-0.5 s | big glyphs (`# < @ ! ?`) flash in the centre; purple and lime neon bars and 4-point sparkles strobe on a dim dot-matrix glyph field |
| 0.5-3.3 s | `text.typed` types in with a cursor; 26 cards fly in from far away and orbit the word as a 3D ring (halftone dots first, then the real picture); the ring speeds up, rushes past the camera and blurs out |
| 3.3-6.45 s | a painted meadow with clouds, birds and butterflies, pastel-washed and then saturating; three cards slide in on the right, then the rest fly into a 12-card bento wall. `bento[0]` types on the hero card, `bento[1]` types vertically on a tall glass card, two cards swap pictures, and `bento[2]` types on a white card. The camera then zooms into that card |
| 6.45-~8.8 s | dark dot-wave field; a glowing gradient orb pops in and slides left; `headline` appears word by word (blur to sharp), then `sub` wipes in; everything defocuses |
| ~8.8-11.1 s | glitch (hue-shifted, sliced) into the hero: a long-exposure blue/white flower on a blue-to-orange sky, flying `! @ # $ % *` symbols and digital rain. `from` blurs in and out, then `to` lands with a boom and the optional logo appears under it. It ends with a fade to black |

The length is about 11.1 s. It grows slightly with a long headline, because the subline always gets about 0.85 s on screen.

### Long cut (~50 s): `chapters`
Add `"chapters"` (one per product, project or theme) and the same four scenes repeat as **beats** of 1.5 bars each, with the finale taking 2 bars:

| Beats | What plays |
|---|---|
| intro | open (`typed` + swirl of everything) → wall (all pictures, `bento`) → orb (`headline` / `sub`) |
| each chapter | open (the chapter's `typed`, its pictures in the swirl; skipped without `typed`) → wall (its pictures first, its `bento`, its `wall` look) → orb (its `headline` / `sub` / `orb` colours) |
| end | finale (`from` / `to` / `url` / logo), 2 bars |

Four chapters with three typed openers give 23 bars, which is ~50 s at 109 BPM.
- **Pictures:** tag each with `"tag"` to file it under its chapter.

### Showcase styles: one app per chapter
A chapter can swap its wall for a **showcase style** with `"style"`, which suits a portfolio: each skill is shown through a real app. The chapter's own texts go inside the beat, so it has no orb after it.

| `style` | Bars | What plays | The chapter gives |
|---|---|---|---|
| `browser` | 2 | A browser window rises in and types the app's URL. The page (the first tagged picture) loads and scrolls if it's tall, and a second tagged picture floats over the corner, for example the mobile view. The text column sits on the right | `url`, `kind`, `title`, `desc`, `stack` |
| `phone` | 2 | Up to three floating phones show the tagged pictures (portrait mobile screenshots; tall ones scroll). The text column sits on the left | `kind`, `title`, `desc`, `stack` |
| `terminal` | 2 | A code window types `points` one line at a time (each line gets a green ✓ when done), beside the tilted first tagged picture | `kind`, `title`, `points`, `term` (window title), `stack` |
| `carousel` | 3 | A 3D carousel brings the tagged pictures forward one at a time, each fully visible with its caption and a position indicator. The neighbours sit dimmed at the sides. Best for app mockups or square pictures, which a wall would crop. The text column sits on the left | `kind`, `title`, `desc`, `captions` (one per picture), `stack` |
| `player` | 3 | A video player plays real footage from the user's own films: a play button pops, then each clip plays in turn with "Now playing" and its title, a progress bar and a dip at every cut. A strip of the tagged pictures (covers) sits under the player, with the playing episode lit up. The text column sits on the left | `kind`, `title`, `desc`, `stack`, `clips: [{file, at, len, title, thumb}]` |
| `quote` | 2 | Kinetic type: each word rises out of its line, as big as fits in 3 lines. The `highlight` words glow in a gradient and get underlined, a big quote mark pops in and the `by` line fades in. No pictures needed | `quote`, `highlight`, `by` |
| `services` | 2.5 | "What I build": up to 4 glass cards flip in, each with a line icon (`web`, `mobile`, `api`, `ai`), a title and a stack line, while a spotlight sweeps across them | `kind`, `title`, `items: [{icon, title, sub}]` |
| `skills` | 3 | Technologies in columns by area, each tile with the person's own level (`Expert` filled, anything else outlined), plus "N technologies across M areas" counting up | `kind`, `title`, `groups: [{name, items: [[tech, level]]}]` |
| `heatmap` | 2.5 | A year of commits as a contribution calendar: it sweeps in column by column, the busiest day gets a tooltip, and the `stats` count up | `kind`, `title`, `heat: {start, days}`, `stats` |
| `timeline` | 3 | Someone's history: an optional cut-out `portrait` slides in, a glowing line draws across `events` (year node, a picture by `tag`, title, sub), then `stats` count up | `eyebrow`, `title`, `events`, `stats` |

- `kind` is the small eyebrow line, for example "AI developer tool · 2026". `stack` becomes tech pills that pop in.
- Use `colors: {"accent": …}` per chapter for the pills, cursor and eyebrow, and `orb` for the background glows.
- **Intro order:** `"intro"` sets the intro beats: the default is `["open", "wall", "orb"]`. `["open", "timeline", "orb"]` puts the top-level `"timeline"` right after the name.
- **Portrait:** the top-level `"portrait"` is a cut-out PNG with transparency for the timeline.
- **Facts only.** For a person, take every year, title, number and stack from their own site or CV, never from guesses.
- **Pictures:**
  - Capture live apps at desktop size (1440×900) and phone size (390×844 at 2×) with headless Chrome after scrolling. The project's pictures folder must hold copies, because outside folders get moved or deleted.
  - Free-tier hosts (Render) can show "Service Suspended". Use the screenshots on the person's own project pages instead.

`examples/chy-devit-journey.json` is a full ~48 s example: intro timeline, then GenNal (terminal), Spin (phone), GenDocs (browser), Flutter apps (carousel), games (browser) and cartoons (player, playing real footage).

### Themes and effects
- **`"theme"`** re-skins every scene at once: stage backgrounds, text, glass cards, shadows, the orb, browser chrome, tooltips and the end card.
  - `dark` (default).
  - `light`: an editorial off-white page, dark ink, white cards, indigo accents and a pastel sky.
  - `neon`: a synthwave horizon with a striped sun, a moving magenta grid floor and scanlines, plus hot-pink and cyan accents.
  - `terminal`: a green CRT with monospace type (Menlo), a phosphor grid, a rolling scan band and dark tube corners.
  - `aurora`: a night sky with stars and flowing green, teal and violet aurora ribbons, plus glass cards.
  - `paper`: a print look with warm paper, serif type (Georgia), red and blue ink blobs, halftone dots, paper fibres, ink outlines and hard offset shadows.
  - Each theme brings its own colours (and font for English); `colors` in promo.json still overrides them.
  - Remove per-chapter `colors` / `orb` in a themed copy so the theme's palette rules. Set wall chapters to `"wall": "dark"` so they use the theme's stage instead of the meadow.
- **`"effects"`** is a post layer over every frame. Give a list, or `"all"`:
  - `zoom`: a slow push-in on every scene.
  - `shake`: a punch-in and shake on each cut.
  - `chroma`: a red/cyan split on each cut.
  - `flash`: a white flash on each cut.
  - `leaks`: warm light leaks drifting across at cuts.
  - `sweep`: a light beam after each cut.
  - `particles`: floating dust in the theme colours.
  - `vignette`: darker edges.
  - `grain`: animated film grain.
  - `glitch`: sliced, shifted strips and colour blocks on cuts.
  - `pixel`: the picture breaks into blocks across each cut.
  - `zoomblur`: a radial zoom blur out of each cut.
  - `rays`: slow god rays from the top-left.
  - `bokeh`: big soft out-of-focus lights.
  - `scan`: CRT scanlines with a faint flicker.
  - Good sets per theme:
    - `light` / `paper`: `["zoom", "sweep", "leaks", "particles", "vignette", "grain"]`
    - `aurora`: `["zoom", "zoomblur", "sweep", "rays", "bokeh", "particles", "vignette", "grain"]`
    - `terminal`: `["glitch", "pixel", "chroma", "shake", "flash", "scan", "vignette", "grain"]`
    - `neon`: the first nine effects, or `"all"` for all 15.
- **Several looks from one project:** keep one config per look in the same folder (for example `promo-light.json` and `promo-neon.json`, each with its own `name`) and pass that file to `promo.sh`. Render them one after another, because they share `build/`.

**Profile styles: facts only.** `skills`, `services` and `quote` take their words from the person's own site, never from guesses. `heatmap` needs real commit data; build it from local git history only, never by calling an outside service with their name:

```bash
git -C <repo> log --all --since=<start> --format='%an|%ad' --date=short
```

Run that per repo. Keep only the person's author names, skip cloned third-party repos, and count commits per day for 53 weeks. Put the counts in `heat.days` (371 numbers starting at `heat.start`). Say in the video what was counted: commits, projects, active days.

**End card (`ending`).** With `"ending"`, the finale keeps the flower and the "From … / To …" lines, with a soft dark band behind them so white words read on the petals. Then the flower blurs back and an end card rises:
- the cut-out `portrait` on the left;
- an `eyebrow` that types in, the `name` in big gradient letters, and the `role`;
- a pulsing green `badge` such as "Available for projects";
- up to 6 `links` as pills with simple icons (`web`, `github`, `tiktok`, `linkedin`, `mail`).

The finale grows to 3 bars, so the card holds for about 3 s. Take every line from the person's own site, and use only links they gave you.

**Walls stay focused.** A chapter's wall shows only its own tagged pictures, on a layout sized to how many it has:
- 11 or more: the full 12 cards;
- 6-10: 8 bigger cards;
- up to 5: 6 cards with a tall hero card.

With fewer than 4 pictures, built-in UI cards fill the gaps, so tag at least 4. The intro wall (no tag) still uses every picture. For films, prefer `player`; for app mockups, `carousel`.
- **Player clips:** cut each clip (3-4 s, one shot) into the project folder first, for example `ffmpeg -ss 101.5 -t 3.6 -i film.mp4 -an clips/x.mp4`. `assets.py` turns each one into frames at its own frame rate (up to 30 fps). Clips play muted under the song.
- **Wall looks:** `"meadow"` (day), `"dusk"` (sunset) or `"dark"` (the dot-wave field with glows in the chapter's orb colours). Alternating them keeps the chapters apart.
- **Music sync:**
  - With `music`, `assets.py` measures the song's tempo and its drop (the biggest lift in energy, snapped to a kick drum). The video starts so that the first cut, after the intro swirl, lands on the drop, and every later cut sits on the bar grid.
  - Check the printed `music: … bpm, drop at … s` line. If it's wrong, give `bpm` and `musicDrop` (song seconds) yourself.
  - Use `sfxLevel` (for example -4) to sit the effects under the song.
- **Copyright:** a commercial song can get the video muted or claimed when posted. Mention this, and suggest the platform's own sound library for public posts.

Requirements: ffmpeg, Node 22+, Google Chrome or Chromium (`CHROME_PATH`), and a Python with numpy and scipy (`PROMO_PY`; `promo.sh` finds one by itself).

## Workflow

### 1. Gather what the promo needs
- **Cards (8-20 pictures):** screenshots of the product, website, app or dashboard; design work; or stills from the user's videos. Images and videos both work. A video gives one still, at `"at"` seconds or at 30 % of its length. Landscape pictures go to the wide slots and portrait ones to the tall slots. With fewer than 8, built-in UI cards fill the rest (search bar, form, chart, gradient orb, pill and so on, labelled with `text.labels`). Look at the pictures first and drop ones that are mostly empty.
- **Texts:** keep them short, because the scene types and reveals them at fixed speeds.
  - `typed`: one word or name with punctuation, about 4-8 letters ("SaaS.", "KumNit.").
  - `bento`: three short phrases (1, 2-4 and 2-3 words).
  - `headline`: 5-8 words. `sub`: one line of up to about 90 characters.
  - `from` / `to`: the closing "From … / To …" pair.
  - For Khmer (`"lang": "km"`), write natural Khmer. Put a space between the chunks of `headline`, `from` and `to` that should appear one at a time. Kantumruy Pro is bundled.
- **Optional:**
  - `logo`: shown under the last line. An opaque logo becomes a rounded app icon.
  - `text.url`: a website line on the end card.
  - `hero`: the user's own finale image instead of the flower.
  - `backdrop`: an image instead of the painted meadow.
  - `music`: their own track. In the long cut its drop lands on the first cut; set `musicStart` to override.
  - `chapters`: the ~50 s long cut, with each chapter's `tag`, `typed`, `bento`, `headline`, `sub`, `wall` and `orb`.
  - `sfxDir`: a folder of their own sound effects.
  - `colors`: brand colours for the neon, orb, sky and symbols.

### 2. Write the project
Make a project folder and copy `examples/kumnit-saas.json` (or `-km.json`) into it as `promo.json`, then edit it. Every key is described in `references/config.md`. Paths are relative to the project folder.

### 3. Preview (about 10 s)
```bash
<skill>/scripts/promo.sh <project>/promo.json --preview
```
This prepares the pictures (and measures the music) and renders 12 stills (one per beat in the long cut) to `out/<name>-preview.png`. **Read it** and check:
- The typed word is clear of the cards.
- No text is crammed: long texts shrink to fit, but they read worse.
- The hero card (big, left) shows a good picture: it takes the first landscape picture in `cards`.
- The finale text is readable over the flower or hero.

### 4. Render (under a minute; about 4 minutes for the long cut, so run that one in the background)
```bash
<skill>/scripts/promo.sh <project>/promo.json
```
The stages run in this order: assets, plan (timeline and sound cues from the scene), render (3 Chrome renderers, `--jobs N`), mix, encode.
- `--from mix` re-mixes the sound and re-encodes without rendering the frames again.
- `--from render` redraws the picture.

Output: `out/<name>-1080p60.mp4` and `out/<name>-contact.png` (about 30 frames across the video).

### 5. Check before handing it over
- Read the contact sheet.
- `ffprobe` should show about 11.1 s (classic) or the beats' total (long; `build/cues.json` lists every beat). The mix is normalised to -14 LUFS / -1 dBTP: measure it with `ffmpeg -i out.mp4 -af ebur128 -f null -`.
- The mix stage prints how many effects came from `sfxDir` and how many were synthesised.
- You can't hear the result, so tell the user what you checked and ask them to listen. The intro clicks and the meadow impact are the loudest moments.

## Tuning
- **Timing:**
  - `plan()` at the top of `scripts/scene.mjs` holds the classic scene times.
  - `beatSpecs()` lays out the beats: `mapT()` moves and stretches those times into each beat.
  - The sound cues in `cuesFor()` follow automatically, because `audio.py` reads them from `build/cues.json`.
- **Look:**
  - Colours come from `colors`.
  - The bento layout is the `SLOTS` table in `scene.mjs`.
  - The meadow, flower and orb are drawn in `buildMeadow`, `drawFlower` and `drawOrb`.
- **Sound:** the file names tried in `sfxDir` are the `SFX` table in `scripts/audio.py`, with variants picked per cue. The bed's chords and sections are in `make_bed()`.
- **Size:** 1920×1080 only, as in the template. A vertical 9:16 version would need its own layouts.
