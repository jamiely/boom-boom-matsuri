# Boom Boom Matsuri: game design (proposal)

A whimsical festival drum rhythm game for the Vermilion cabinet's portrait monitor (1050×1680). Play it alone with
both huge buttons, one per hand, or with two players on one huge button each.

**Theme (the user chose it): cooking at a festival.** Each player runs a food stall at a summer night matsuri, and the
buttons are their chef tools:

- every note is a cooking action: chop, flip, simmer, whisk, knead;
- each song is a recipe, and the dish builds up on screen as you play;
- lanterns, a hungry crowd of critters and fireworks fill the festival around the stalls.

It takes its spirit from Japanese arcade drum games, but everything is original. No Taiko no Tatsujin or Bandai Namco
characters, names, art, songs, fonts or "don/ka" call words.

- Working name: **Boom Boom Matsuri** (folder and repo `boom-boom-matsuri`, GitHub `jamiely/boom-boom-matsuri`).
- Stack: the same as the other cabinet games. Vite, TypeScript, Three.js, an Electron portable Windows build, a
  GitHub `latest` release from `main`, `--fullscreen`, F11, and daily updates through `electron-games.json`.

> **Reading of the request.** "1 player using button each" is read as **one player using both huge buttons, one per
> hand** (left controller = left hand, right controller = right hand). "2 players using 1 button each" is read as each
> player owning their own controller's huge button. Start buttons are for joining, menus, and hold-to-exit; you never
> press them during a song.

## Controls and cabinet mapping

### What Vermilion has today

These were read from the live profiles in `C:\Users\arcade\Documents\JoyToKey\*.cfg` over SSH. The values are
JoyToKey virtual-key codes: `20` Space, `43` C, `25` Left, `27` Right, `12:73` Alt+F4.

| Profile | Joystick 1 B7 (huge) | Joystick 1 B5 (start) | Joystick 2 B7 (huge) | Joystick 2 B5 (start) |
| --- | --- | --- | --- | --- |
| NeonReef, CoinQuake | Space | C | Space | C |
| FastDrop | Space | Alt+F4 | Space | Alt+F4 |
| Lumberjack | Left | — | Alt+F4 | Right |

Every game today maps **both controllers to the same keys**, so a game cannot tell P1 from P2. Lumberjack is the one
exception, and its Joystick 2 row looks odd (huge = Alt+F4). Button numbers must be confirmed per controller at the
cabinet (see the button test below). Each hook, `C:\arcade\<Game>\JoyToKey_<Game>.ahk`, does four things:

- it starts JoyToKey with the game's `.cfg`;
- it waits for the exe;
- it closes the game when `c` is held 1.5 s (`KeyWait, c, L T1.5`, scoped with `#IfWinActive`);
- it kills JoyToKey and releases the keys when the game exits.

### Proposed mapping: `BoomBoomMatsuri.cfg`

| Physical | JoyToKey | Key | In game |
| --- | --- | --- | --- |
| Joystick 1 Button 7 (P1 huge) | `Button07=1, 46:00:00:00` | **F** | P1 drum / solo left drum |
| Joystick 2 Button 7 (P2 huge) | `Button07=1, 4A:00:00:00` | **J** | P2 drum / solo right drum |
| Joystick 1 Button 5 (P1 start) | `Button05=1, 43:00:00:00` | **C** | P1 join / confirm; hold 1.5 s = exit |
| Joystick 2 Button 5 (P2 start) | `Button05=1, 56:00:00:00` | **V** | P2 join / confirm; hold 1.5 s = exit |

- F and J are the classic home-row rhythm keys, so a keyboard plays the same way in the browser build.
- C stays the cabinet's "start/credit" key, as in every other game.
- The hook `JoyToKey_BoomBoomMatsuri.ahk` copies Neon Reef's, with two `~c` and `~v` hold-to-exit hotkeys scoped to
  the game's window, and `SendInput, {f up}{j up}{c up}{v up}` on exit.
- If Joystick 1 turns out to be the **right-hand** controller, swap F and J in the cfg. The game never has to change.
- The game ignores `event.repeat`, because JoyToKey repeats must not count as hits (Glowfall's `ButtonLatch`).
- A **button test** page in the operator menu shows which key each physical button sends, so the mapping can be
  checked at the cabinet in 10 seconds.

## Modes

The title screen says "BANG YOUR DRUM TO JOIN!".

- Tapping a huge button (or that side's start) lights that side's mascot.
- After 3 s, or at once if both have joined, it moves on:
  - **one side joined → Solo** (both drums are yours);
  - **both joined → choose Versus or Co-op**. Each player taps their own drum to vote; if the votes differ, it picks
    one at random with a roulette wheel.

A session is **3 songs**. Clearing all three unlocks a **bonus song**.

### Solo: one player, two drums

- One central note lane, read Taiko-style by colour:
  - **red BOOM** notes = left drum;
  - **teal PIK** notes = right drum.
- Each note also leans slightly toward its side and carries a tiny ◀/▶ tab, so colour is never the only cue.
- **BIG** notes (double-size, gold rim) need **both drums together**, within 50 ms of each other.
- Your mascot sits at the hit circle and swings left or right drumsticks to match the buttons you press.

### Versus: two players, one drum each

- Each half of the screen is a lane with the **same one-button chart** (see "1-button charts").
- It is a score race, with a **tug-of-war rope** between the mascots that slides toward whoever leads.
- Each player has their own combo, fever and clear gauge.
- At the end: a WINNER!! stamp and a sulking loser mascot (sad, never mean).

### Co-op: duet, one drum each

- The Solo chart is split in two: **P1 plays the red notes and P2 plays the teal notes**, each in their own lane.
- BIG notes become **HIGH-FIVE** notes that both players must hit together. They spark a beam between the mascots.
- The two players share one combo and one clear gauge.
- Co-op therefore needs no extra charting: it is the Solo chart, played by two people.

### Portrait layouts (1050×1680)

```
   SOLO                                  VERSUS / CO-OP
┌──────────────────────────┐          ┌─────────────┬─────────────┐
│ SCORE 123,450  ×42 COMBO │          │ P1 98,200   │   P2 87,100 │
│ ▓▓▓▓▓▓▓▓░░ lantern gauge │          │ ▓▓▓▓▓░ ×31  │  ×12 ▓▓▓░░  │
│  🏮   🏮   🏮   🏮   🏮   │          │ 🏮  🏮  🏮  │  🏮  🏮  🏮  │
│   ╔══════╗  festival     │          │    ( )      │      ( )    │
│   ║ (●)  ║  stage +      │          │    (●)      │      (●)    │
│   ║  (○) ║  critters     │          │     │       │       │     │
│   ║ (●)  ║  dancing      │          │    ===      │      (●)    │
│   ║ (◉◉) ║ ← BIG         │          │    (●)      │      ( )    │
│   ║  (○) ║               │          │  ─(◎)─ hit  │  ─(◎)─ hit  │
│  ─╫(◎)───╫─ hit circle   │          │  ◕‿◕ P1     │  ◕‿◕ P2     │
│   ╚══════╝               │          │ ~~~~~~~ tug-of-war ~~~~~~~ │
│    ◕‿◕  your mascot      │          │ crowd crowd crowd crowd    │
│ [◀ LEFT DRUM][RIGHT ▶]   │          │ [ P1 DRUM ] │ [ P2 DRUM ] │
└──────────────────────────┘          └─────────────┴─────────────┘
```

- Notes scroll **top to bottom**. A horizontal Taiko-style lane would be only about 1.2 s of read time across 1050 px;
  vertically there is about 2 s.
- **Solo uses a Guitar Hero-style perspective highway** (milestone 2a, after the user asked to use more of the screen):
  the BOOM and PIK lanes sit side by side and fill the width; notes appear at the far end and grow as they come down
  to the hit line at about 66% of the height. The view always shows 1.9 s of song, whatever the tempo. BIG notes are
  pancakes spanning both lanes; whisks and kneads span both; simmers and hot pans sit in their drum's lane.
- The chef, the counter and the dish own the band under the hit line, and judgement stamps go there too, so nothing
  covers incoming notes.
- Each player's half matches the physical side of their controller.

## 1-button charts: keeping one button interesting

A single button cannot vary *which* button, so it varies *how* and *when*:

| Note | Looks like | What you do | Notes |
| --- | --- | --- | --- |
| **Tap: Chop** | a round veggie bubble with a face | hit once | the backbone; a knife thwack sends a slice flying into the pot |
| **Double: Double Chop** | two fused veggies | two quick hits (1/16 apart) | the one-button stand-in for BIG |
| **BIG: Pan Flip** (Solo, both drums) | a giant gold-rimmed pancake | both drums together | the pancake flips up with a big squash-and-stretch |
| **Hold: Simmer** | a pot on a string of steam | press at the head, release at the tail | let go too late and it boils over; Taiko has no holds, the cabinet buttons do |
| **Drumroll: Whisk** | a long yellow cream bar | mash as fast as you can | every hit scores; the bowl of cream grows |
| **Balloon: Knead** | a dough ball puffing its cheeks | N hits before the tail | it puffs up and pops out as a loaf; a missed one deflates with a raspberry |
| **Don't press: Hot Pan** | a sizzling red pan with "!!!" | **don't** press while it passes | touch it and the chef's face gets singed and smoky, and the combo breaks; it scores nothing, it only tempts |
| **Echo: Head Chef** (call and response) | the stall's head chef, a tanuki, chops a 1-bar phrase you hear and see as ghost notes | play it back the next bar from memory; the notes appear only as faint outlines | the best one-button skill test: rhythm memory |
| **Fake-out: Runaway Shrimp** | a shrimp that hops, speeds up or stalls mid-lane | hit it when it reaches the circle | rare, for "unhinged" moments; hardest tier only |

- In **Versus**, Echo can become **Duel**: P1's lane calls and P2's lane answers, then they swap.
- Difficulty tiers:
  - **Snack:** chops, whisks and kneads;
  - **Lunch:** adds double chops, simmers and hot pans;
  - **Feast:** adds the head chef, runaway shrimp and 1/16 runs.

## Songs are recipes

| Song | BPM | Dish | What builds on screen |
| --- | --- | --- | --- |
| 1 Opener | 120 | fluffy pancakes | a stack that grows taller; butter, syrup, then a berry on top |
| 2 Stall rush | 140 | yakisoba noodles | noodles, veggies, a sizzle cloud, sauce swirls |
| 3 Finale | 165 | a giant festival cake | tiers, frosting, sprinkles, candles |
| Bonus | 180 | everything at once | a towering absurd "everything bento" |

- Every GREAT adds a garnish, and combo tiers add a whole layer.
- In Versus, each stall builds its own dish, so the better dish is visibly the winner's.
- In Co-op, both chefs build one shared dish.

## Music

**No licensed music.** All music is original and synthesized in code. That matches the other cabinet games (Glowfall
and Neon Reef synthesize everything with Web Audio) and keeps the repository free of assets.

- **A small step sequencer.** Songs are code: tempo, a pentatonic "yo" scale, patterns and an arrangement. The
  instruments are synthesized:
  - a festival drum (pitched sine body plus a noise click);
  - a rim click;
  - a plucked three-string sound (Karplus-Strong);
  - a breathy bamboo flute (sine with vibrato plus noise);
  - hand claps, wood blocks and chimes;
  - a bass;
  - a crowd "hey!" (formant-filtered noise).
- **Pre-rendered at load.** Each song is rendered once into an `AudioBuffer` with an `OfflineAudioContext` (a few
  seconds while the title is up), then played as one buffer source. The song clock is then sample-exact, and a busy
  frame can never make the music stutter. Hit sounds stay live.
- **Charts come from the song itself, not from beat detection.** The chart generator reads the drum and melody tracks:
  - the kick and taiko hits become BOOM or tap notes;
  - the rim and wood-block hits become PIK notes;
  - fills become drumrolls;
  - phrase ends become balloons;
  - rests become Sleepy Cats;
  - repeated motifs become Echoes.
  A density rule per tier thins or adds notes. This puts the chart exactly on the music with no analysis error.
- **Hand overrides.** Each song can add, remove or retype notes at a beat position, so the charts get polished by hand
  where the generator is dull.
- **First release:** 3 songs × 3 tiers, plus the bonus song:
  1. a bouncy 120 BPM opener;
  2. a 140 BPM lantern-parade march;
  3. a 165 BPM fireworks finale;
  4. bonus: a silly 180 BPM "everyone dances" medley.
- Beat detection on audio files is out of scope (there are no audio files).

## Timing, latency and calibration

### The clock

Everything is judged on the **audio clock**.

1. At `keydown`, read `event.timeStamp`, the time Chromium received the OS event. It is not tied to the frame, so
   frame rate never changes a judgement.
2. Map it to audio time with `AudioContext.getOutputTimestamp()`:
   `songTime = contextTime + (event.timeStamp − performanceTime)/1000 − songStart − inputOffset`.
3. Visuals draw notes at `songTime + visualOffset`.

### Latency budget (button to judgement, then to sound and light)

| Stage | Expected | Notes |
| --- | --- | --- |
| Button → encoder → USB HID | 0–10 ms | the generic VID_0079/PID_0006 encoders usually poll at 10 ms |
| JoyToKey poll → SendInput | 0–16 ms | depends on JoyToKey's polling interval; check it, and lower it in this profile only if needed |
| Windows → Chromium keydown | ~1 ms | `event.timeStamp` captures it, not the next frame |
| **Input total** | **~5–25 ms, ±10 ms jitter** | the constant part is calibrated away; the jitter is well inside the windows below |
| Web Audio → speakers | 20–60 ms | WASAPI shared mode; `outputLatency` reports part of it; HDMI or monitor speakers can add 30–80 ms |
| Frame → glass | 17–50 ms | 60 Hz, compositor, monitor processing |

The constant parts don't matter after calibration. Only **jitter** costs accuracy, and the expected ±10 ms input
jitter is a quarter of the GREAT window.

How it gets measured:

- At boot, a debug overlay (`?debug=1`) logs `baseLatency`, `outputLatency` and the frame-time spread.
- The calibration tap test reports the **standard deviation** of 16 taps. That is the real end-to-end jitter on the
  cabinet, measured with the real buttons. It can only be measured at the cabinet, by a person.
- If it exceeds about 15 ms, the fallback is to read the encoders directly with the Gamepad API (`gamepad.timestamp`,
  about 4 ms polling in Chromium). JoyToKey would then map only the start buttons, which keeps the AHK hold-to-exit.

### Calibration screen (operator menu)

Open it by holding both starts for 3 s on the title, so kids don't wander in. It is driven entirely by the buttons.

1. **Audio offset.** A metronome lantern bounces to 16 clicks. Tap along on either drum. It sets the median offset,
   shows "+38 ms ±6", and lets you nudge it: left drum −5 ms, right drum +5 ms, start to save.
2. **Visual offset.** Notes scroll to the circle while the clicks play. Nudge until they flash exactly on the click.
3. **Button test.** Shows F, J, C and V lighting up for each physical button.

The offsets are saved in Local Storage, which the Vermilion backup already collects.

### Judgement windows

These are generous, because this is an arcade cabinet with casual players.

| Judgement | Window | Points | Stamp |
| --- | --- | --- | --- |
| GREAT | ±45 ms | 100% | 「イイネ!」 GREAT!! |
| GOOD | ±90 ms | 50% | GOOD! |
| BAD / MISS | ±135 ms, or no hit | 0, combo breaks | a little "bonk" |

- Presses with no note nearby are ignored in Solo, Versus and Co-op, except on Sleepy Cats.
- Drumroll hits are not judged; every hit scores.

## Scoring and feedback

- **Score:** a full GREAT combo is worth 1,000,000 on every chart, so scores compare across songs.
- **Bonuses on top:**
  - a combo bonus (+1% per 10 combo, up to +10%);
  - drumroll hits (+100 each);
  - balloon pops (+5,000);
  - Fever doubles everything.
- **Combo:**
  - the counter grows on the mascot's belly;
  - at 10, 25, 50 and 100 the stamps go WOW!!, WILD!!, BONKERS!! and FESTIVAL GOD!!!;
  - each tier brings **more hungry critters** to the queue at your stall: round chicks, a frog with chopsticks, a
    tanuki with a fan, a goldfish in a bag, a lion-dance puppet.
- **Fever ("RUSH HOUR!!"):** a fever meter fills on GREATs. When it is full, the next big note fires it: 8 bars of ×2
  points, flames leap from the stove, fireworks, lantern flashes, the crowd chanting, a camera zoom-in on the chef,
  and the music gains a layer (pre-rendered stems; the live mix just raises their gain).
- **Clear gauge (the order ticket):** each hit fills the ticket and each miss smudges it.
  - There is **no mid-song fail**. Kids always hear the whole song.
  - At the end, a ticket filled past the line gives **ORDER UP!! DELICIOUS!!**; otherwise **A BIT BURNT!**, with a
    sooty mascot.
  - A session is always 3 songs; clearing all 3 unlocks the bonus song.
- **Results screen:**
  - the grade is stamped in like a hanko seal (S, A, B, C, or a "Lucky Cat" for a full combo);
  - counts for GREAT, GOOD and MISS, max combo, rolls and balloons;
  - the mascot does a victory dance or flops;
  - in Versus, the tug rope yanks the loser off-screen into a pile of plushies.
- **High scores:**
  - a top-10 table of session totals, one each for **Solo**, **Versus** (best player) and **Co-op** (team);
  - a per-song best on song select.
  - Initials use Glowfall's one-button `InitialsEntry`: tap to cycle a letter, hold 0.35 s to lock it. In 2P both
    players enter at once, each on their own drum.
- **Song select with one button:** tap = next song, hold = pick; then tap cycles the tier and hold confirms.
  In 2P, either player's drum drives it.
- **Attract mode** (Glowfall's `AttractCycle`): after 30 s idle it cycles title → a demo where the bot plays a song
  perfectly (critters, fever, all of it) → the high-score tables → HOW TO PLAY. Any input returns to the title.
- **Credits:** free play by default; `--credits` turns on Glowfall's `Credits` with C.

## Theme and art direction: "Night Market Kitchen"

This is Glowfall's "Unhinged" taste (faces on everything, comic stamps, a busy background that reacts), dressed as
food stalls at a summer festival. It is cheerful, bright and family-friendly.

### Pillars

1. **The stall is alive.**
   - The foreground is your food stall: a striped awning, a sizzling griddle, and the dish building up.
   - Behind it is a night matsuri that reacts to you: lanterns sway on the beat, the queue of hungry critters bobs and
     drools, more critters line up as the combo grows, and fireworks go off in Fever.
2. **Notes are readable first.** The lane has a cream paper strip with an ink outline, and the scene behind it is
   dimmed. Red and teal are kept out of large background areas.
3. **Everything has a face.**
   - Note bubbles have little faces: excited on approach, squashed on hit, dizzy on a miss.
   - Balloons puff up.
   - Sleepy Cats snore.
4. **Shout, then get out of the way.** Stamps are big and brief, and placed off the lane.
5. **Original.** Our own mascots, words and songs; no Taiko or Bandai Namco characters, names, art, songs, fonts or
   "don/ka" words.

### Mascots

- **Bonbon** (P1 or Solo) is a round tomato chef with a tall wobbly chef hat, a striped festival headband, stubby
  arms with a knife and a spatula, and dot eyes over a huge mouth.
- **Popo** (P2) is a teal steamed-dumpling chef with a leaf sprout on top, freckles, and a ladle and a whisk.
- In Solo, Bonbon holds the knife in the left hand (BOOM) and the spatula in the right (PIK).
- How they react:
  - on a hit: a squash, a "thwack", and the tools blur with motion lines;
  - on a GREAT streak: their eyes turn into sparkles;
  - on a miss: a sweat drop and a wobble;
  - during a roll: they mash with eight arms (a smear frame);
  - in Fever: they wear sunglasses;
  - on a hot-pan touch: singed, smoking hair and a cough of soot;
  - on a fail: they flop flat like a pancake;
  - in Versus they glance at each other and make faces when the lead changes.

### Palette

| Use | Colour |
| --- | --- |
| Ink (never pure black, shared with Glowfall and Coin Quake) | plum `#2b1533` |
| Night sky | indigo `#2a2470` with a violet gradient |
| Lanterns, griddle glow | warm `#ff9f43` and `#ffd166` |
| Stall awnings | red and cream stripes, `#ff4f5e` / `#fff1d6`, desaturated behind the lane |
| BOOM notes | `#ff4f5e` |
| PIK notes | `#27c3c9` |
| BIG and HIGH-FIVE rims, rolls | gold `#f2c94c` |
| Lane paper | cream `#fff1d6` |
| Confetti | pink `#e86aa0`, mint `#5fe0b4` |

### Scene

- Like Glowfall, it is one shader on a full-screen quad:
  - a night sky with drifting clouds that have faces;
  - a moon that winks on every 8th bar;
  - strings of lanterns swaying on the beat;
  - a row of other food stalls with silly signs (in fake katakana, e.g. 「タコヤキ?」「わーい!」) and steam puffing
    on the beat.
- **Foreground:** your stall's counter and griddle across the bottom band, with the dish building on a plate beside
  the hit circle.
- The critters and crowd are cheap instanced sprites bouncing on the beat.
- Budget: at most 1.5 ms of GPU time on the RTX 3060.

### Juice

Coin Quake's `juice/core.ts` provides trauma shake, flash, FOV punch and slow-mo. Here, **hit-stop and slow-mo never
touch the song clock**: they only freeze the visual layer for one or two frames.

| Moment | Effect |
| --- | --- |
| GREAT | a ring burst, a tiny punch, the veggie split in two with a slice flying onto the dish |
| BIG or HIGH-FIVE | a 2-frame freeze, a screen flash, a shake, a pancake flipping across the screen, the comic word 「ジュワー!」 "SIZZLE!" |
| Knead pop | a loaf bursts out with a flour-cloud confetti cannon |
| Milestone stamps | slant in with a speed-line band |
| Fever | a striped cut-in with the mascot yelling "RUSH HOUR!!" (いらっしゃい!), stove flames, then fireworks |
| Miss | a quiet "bonk" and a sweat drop; misses are never punished loudly |

### Cabinet-wide lessons (from Glowfall feedback)

1. **Every drum hit is juicy and layered.**
   - Sound: a body thump, a stick click, a short air puff and a crowd "hup" on GREAT. No thin blips.
   - Visual recoil: the mascot squashes, the drum skin puffs out a ring, and the camera kicks toward the hit side by
     a few pixels.
2. **Song clear is a Peggle-level celebration.** The trigger is FESTIVAL CLEARED!!, the session clear, or a full
   combo. It has:
   - no finale music: this is a music game, so the song itself is the payoff (user, 2026-11-26). The clear plays
     only noise: a big drum hit, pot-lid crashes, sizzles, applause and the crowd cheering;
   - volleys of fireworks erupting from the bottom of the screen;
   - a confetti storm;
   - the finished dish is revealed under a cloche, and fireworks shoot from the stoves;
   - every critter and the crowd cheering, and a critter food critic who swoons;
   - a confetti storm of sprinkles;
   - a giant hanko stamp, "DELICIOUS!!" (おいしい!), shake and zoom;
   - a score tally that counts up line by line.
   Any drum skips it after 1.5 s. The end of Fever gets a smaller version of the same.
3. **Retry and continue start fresh.** "Play again" and the next session reset the score, combo, gauges, fever, chart
   cursor, song clock and critters. A core test plays a song partway, retries, and asserts a fresh state, with the
   song restarting at its first beat.
4. **One theme drives it all.** Night Market Kitchen shapes the backgrounds (the stalls and the festival), the
   mascots (the chefs) and the celebration (the dish reveal and the hungry crowd).
5. **WIP screenshots show gameplay**: notes scrolling, hits and Fever. Not menus.

### Sound

- Hit sounds are tuned so you can **hear** which drum you hit:
  - BOOM is a deep festival drum layered with a knife thwack on a board;
  - PIK is a bright rim click layered with a spatula on the griddle.
- The kitchen kit in the songs: pot-lid cymbals, wooden-spoon clicks, sizzle hi-hats, a bouncy bass, and festival
  flute and plucked strings.
- There are crowd "hey!" and "yum!" calls on combo tiers, a slide whistle on a fail, and a gong and a fire whoosh at
  the start of Fever.
- A reduced-motion option (and `prefers-reduced-motion`) stops the shake, the zooms and the strobing lanterns.
