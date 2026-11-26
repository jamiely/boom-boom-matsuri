# Boom Boom Matsuri: assessment

**Verdict:** this is a medium-large new game. It is buildable on the existing cabinet stack. The risk is in timing
and the chart and music feel, not in the tech.

## Complexity: medium-large

- **The rendering is simple.** Notes are 2D sprites on a lane, plus one background shader and some critter sprites.
- **The hard parts:**
  - an audio-clock judgement loop that stays exact;
  - a step sequencer with an offline renderer and the instruments to go with it;
  - a chart generator good enough to *feel* hand-made;
  - three play modes sharing one core.
- Real latency can only be checked at the cabinet, with a person pressing buttons.

## Code delta (new repo, about 4.5–5.5k lines of TS)

| Area | Lines | Notes |
| --- | --- | --- |
| Timing core (clock, judge, notes, scoring, gauges, modes) | ~900 | pure, unit-tested |
| Sequencer, instruments, offline render, live hit sounds | ~900 | |
| Songs, chart generator, overrides (4 songs × 3 tiers) | ~800 | data plus generator |
| Render: lane, notes with faces, mascots, critters, backdrop shader | ~1,400 | |
| UI: title and join, song select, results, initials, calibration, button test, attract | ~700 | |
| Juice, Electron main/smoke, CI | ~400 | mostly copied |
| Tests | ~600 | |

Outside the repo, about 60 lines go into `lavender-arcade-backup`:

- the JoyToKey `.cfg` and the AHK hook;
- an `electron-games.json` entry;
- the LaunchBox entry, `RESTORE.md`, and the `test.sh` checks.

Nothing is deleted from other repos.

## Reuse

- **From Glowfall:**
  - `src/rules/arcade.ts`, whole: `ButtonLatch`, `InitialsEntry`, high scores, `Credits`, `AttractCycle`;
  - the Electron `main.mjs`, `window.mjs` and smoke scripts;
  - the `release-electron.yml` workflow;
  - the scheme-served offline assets and the `autoplay-policy` switch;
  - the sound engine's unlock, limiter and lookahead pattern;
  - the art-direction approach (one-quad shader backdrop, faces, stamps).
- **From Coin Quake:** `src/juice/core.ts` (trauma, flash, punch, slow-mo; already engine-free), `particles.ts` and
  `popups.ts`, plus `toon.ts`'s ink.
- **From Neon Reef:** the JoyToKey and AHK hook pattern, and the LaunchBox `--fullscreen` entry.
- **New:** the clock and judge, the sequencer and instruments, the chart generator, the mode logic, mascots and
  critters.

## Recommended approach

Build the full design in three playable milestones, each pushed to `main` as a `latest` release:

1. **Timing first: one song, Solo.**
   - Includes the clock, judge, calibration and button test, plus a plain lane.
   - Install it on Vermilion with the new cfg and hook, and **measure tap jitter at the cabinet** before investing in
     art.
   - Exit criteria: jitter σ ≤ 15 ms and the offsets saved.
2. **Game: all modes.**
   - Adds the sequencer, 3 songs, the generator and overrides, Versus and Co-op, scores, initials and attract.
3. **Show: Lantern Night.**
   - Adds the mascots, critters, backdrop, juice and Fever, then the bonus song.

WIP screenshots at 1050×1680 go out through every milestone.

## Alternative (much easier): "Solo taps only"

- **What it is:** one mode for 1–2 players (two independent lanes, each a one-button chart of taps and drumrolls), two
  songs, simple synth beats, and no Echo, Sleepy Cats or generator, with charts written by hand as beat lists.
  Roughly 2.5k lines.
- **What it gives up:**
  - the two-drum Solo (the most Taiko-like way to play);
  - Co-op;
  - call-and-response;
  - most of the variety in the charts.
- It would feel like a tech demo after a few plays.

## Risks, and what the user sees

| Risk | What you'd see | Mitigation |
| --- | --- | --- |
| **Input jitter** through JoyToKey's poll plus the encoder | GREATs that feel random | measure in milestone 1; fall back to the Gamepad API for the huge buttons and keep JoyToKey for start and exit (decision 3) |
| **Audio output latency** (HDMI or monitor speakers) | hits feel "late" until calibrated | calibrate once; the offset is persisted and backed up |
| **Music quality** (synthesized) | songs sound "chiptune-y" | a festival palette (drums, plucks, flute) suits synthesis; a sequencer is cheap to iterate; WIP audio clips go to you |
| **Chart quality** (generated) | samey or awkward patterns | generator plus per-song hand overrides, with playtests at each tier |
| **Controller order** (Joystick 1 might be the right side) | drums swapped | swap F and J in the cfg only; the button test shows it |
| **Two-press BIG notes** and 50 ms chords for kids | missed BIGs | a 50 ms chord window is generous; Picnic has no BIGs |
| **Originality** | resemblance to Taiko | own names, mascots, words and songs; the lane runs vertically; no don/ka |
| **Effort** | about 3 milestones of work | each milestone is playable and shippable on its own |

## Decisions

1. **Name:** (a) Boom Boom Matsuri; (b) Lantern Drums; (c) Festival Thump.
2. **Modes at launch:** (a) Solo, Versus and Co-op; (b) Solo and Versus, Co-op later; (c) the "Solo taps only"
   alternative.
3. **Huge-button input path:** (a) JoyToKey keys (F, J, C, V), measured in milestone 1, with the Gamepad API as a
   fallback only if jitter is over 15 ms; (b) the Gamepad API from the start, with JoyToKey for start and exit only.
4. **Lane direction:** (a) vertical, top to bottom (more read time in portrait); (b) horizontal, like Taiko.
5. **Fail rule:** (a) no mid-song fail, clear or not at the end, 3 songs per session; (b) a health bar that can end a
   song early.
6. **Music:** (a) original synthesized songs from a step sequencer, with charts generated from the song's tracks plus
   hand overrides; (b) charts fully hand-written, tap by tap.
7. **One-button note set:** (a) taps, doubles, holds, drumrolls, balloons, Sleepy Cats and Echo, with fake-outs on hard
   only; (b) taps, drumrolls and balloons only.

My picks: 1a 2a 3a 4a 5a 6a 7a.

## Decided (user, 2026-11-26)

- **Theme: cooking at a festival** ("Night Market Kitchen"), chosen over a pure kitchen. Each player runs a food stall
  at a night matsuri, and the notes are cooking actions. See `GAME_DESIGN.md`.
- **2a 3a 4a 5a 6a 7a confirmed:**
  - Solo, Versus and Co-op at launch;
  - JoyToKey F, J, C and V, with the Gamepad API as a fallback;
  - a vertical lane;
  - no failing mid-song;
  - generated charts plus hand overrides;
  - the full note set.
- **Name:** Boom Boom Matsuri stays the working name. It still fits a festival of food stalls, and it is cheap to
  rename before the first cabinet install.
- **Milestone 1** must be tried at the cabinet by a person (tap jitter, offsets) before the art work in milestone 3.
  Lumberjack's Alt+F4 on Joystick 2 was handed to #2584.
