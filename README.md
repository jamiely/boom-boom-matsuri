# Boom Boom Matsuri

A two-button festival cooking rhythm game for a portrait display. You run a food
stall at a night matsuri. Red BOOM notes are the left drum, teal PIK notes the right drum, and gold FLIP notes need
both drums together. The design is in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md), the plan and decisions in
[docs/ASSESSMENT.md](docs/ASSESSMENT.md).

**Status: milestone 2a.** Solo, four songs, each at Snack, Lunch and Feast:

| Song | BPM | Dish | Features |
| --- | --- | --- | --- |
| Flip Flop Pancakes | 120 | fluffy pancakes | chops, flips, whisks |
| Midnight Miso Simmer | 84 | miso soup | simmer holds, kneading |
| Yakisoba Toss-Up | 150 | yakisoba | fast BOOM-PIK runs, whisks, hot pans |
| Birthday Cake Finale | 170 | festival cake | flips, kneads, whisks |

- **Highway:** notes come down a Guitar Hero-style perspective highway, with the BOOM lane on the left and the PIK lane
  on the right. A note is on the hit line exactly when it is heard; judging stays on the audio clock.
- **Notes:** chop (tap a drum), FLIP (both drums), whisk (mash), simmer (hold its drum to the end), knead (mash until
  the dough pops) and hot pan (don't press its drum).
- **The chef** (Bonbon) has his own animation for each: chop, pan flip, whisk, simmer, knead, a singed smoky face on a
  hot pan, a miss wince, an idle beat bounce and combo hype. `?chefs=1` shows the gallery.
- Calibration, a button test, a results celebration and a fresh retry.

Versus and Co-op come next (see the assessment).

## Controls

| Key | Cabinet button | Action |
| --- | --- | --- |
| **F** (or ←, or tap the left half) | P1 huge button | left drum (BOOM); menus: tap = next, hold 0.35 s = pick |
| **J** (or →, or tap the right half) | P2 huge button | right drum (PIK) |
| **C** | P1 start | start, confirm |
| **V** | P2 start | start, confirm |
| **C + V** held 3 s on the title, or **K** | | calibration |
| **B** | | button test |
| **M** | | mute |
| **F11** | | toggle fullscreen |

Desktop `--fullscreen` starts fullscreen; Escape quits. Key repeats never count as hits.

## Timing

- **The judge.** Presses are judged by their keydown `event.timeStamp`, mapped onto the audio output clock with
  `AudioContext.getOutputTimestamp()` (smoothed). Frame rate never changes a judgement.
- **The song.** It is synthesized once at load (about 0.3 s for the 51 s song) into one buffer, so the music clock is
  sample-exact.
- **Windows.** GREAT ±45 ms, GOOD ±90 ms, MISS ±135 ms.

### Calibration ("Kitchen check")

1. Tap either drum on 16 clicks. It shows the median offset and the spread (σ), and sets the input offset. The drums
   then nudge it by ±5 ms, and start moves to step 2.
2. Notes come down the same highway as in a song and cross the hit line on each click. Nudge the picture offset until they land as the click sounds. Start
   saves.

Offsets live in Local Storage under `bbm-offsets`.

**At the cabinet, check the σ from step 1.** About 15 ms or less means JoyToKey's path is fine. Much more means the
huge buttons should be read with the Gamepad API (decision 3 in the assessment).

## Desktop installation

Run the portable executable directly, or add it to LaunchBox with `--fullscreen`.
Map your controller to the keyboard controls above; controller setup is managed outside this repository.

## Development

```sh
npm install
npm run dev              # browser, http://127.0.0.1:5173 (?autoplay=1 for the bot)
npm test                 # unit tests: judge, clock, charts, fresh retry
npm run typecheck
npm run electron:smoke   # Electron build, real F/J/C key events judged
npm run capture -- http://127.0.0.1:5173/ captures 16,27,56   # 1050×1680 gameplay screenshots
npm run build:electron:win
```

Pushes build Windows artifacts. Publishing requires a manual workflow run with audit approval.
