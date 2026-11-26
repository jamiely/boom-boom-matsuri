# Boom Boom Matsuri

A two-button festival cooking rhythm game for the Vermilion cabinet's portrait monitor (1050×1680). You run a food
stall at a night matsuri. Red BOOM notes are the left drum, teal PIK notes the right drum, and gold FLIP notes need
both drums together. The design is in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md), the plan and decisions in
[docs/ASSESSMENT.md](docs/ASSESSMENT.md).

**Status: milestone 1 (timing first).** One song (Flip Flop Pancakes, 120 BPM) in Solo, at three tiers:

- calibration and a button test;
- a results screen with the song-clear celebration;
- retry that starts fresh.

Versus and Co-op, more songs and the full art come in milestones 2 and 3.

## Controls

| Key | Cabinet button | Action |
| --- | --- | --- |
| **F** (or ←, or tap the left half) | P1 huge button | left drum (BOOM); menus: tap = next, hold 0.6 s = pick |
| **J** (or →, or tap the right half) | P2 huge button | right drum (PIK) |
| **C** | P1 start | start, confirm; hold 1.5 s to exit (AHK hook) |
| **V** | P2 start | start, confirm; hold 1.5 s to exit (AHK hook) |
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
2. Notes scroll onto the circle on each click. Nudge the picture offset until they land as the click sounds. Start
   saves.

Offsets live in Local Storage under `bbm-offsets`.

**At the cabinet, check the σ from step 1.** About 15 ms or less means JoyToKey's path is fine. Much more means the
huge buttons should be read with the Gamepad API (decision 3 in the assessment).

## Cabinet install (Vermilion)

The files are in [`cabinet/`](cabinet):

- `BoomBoomMatsuri.cfg` goes to `C:\Users\arcade\Documents\JoyToKey\`.
  - Joystick 1 Button 7 = F, Joystick 2 Button 7 = J, Button 5 = C / V.
  - If the drums come out swapped (check with the button test), swap F and J here.
- `JoyToKey_BoomBoomMatsuri.ahk` goes to `C:\arcade\Boom Boom Matsuri\`.
  - It loads the profile, closes the game when C or V is held 1.5 s, and stops JoyToKey and releases the keys on exit.
  - Add it in LaunchBox as a before-launch additional app, and give the game entry `--fullscreen`.
- `lavender-arcade-backup` still needs:
  - an `electron-games.json` entry (asset `^Boom-Boom-Matsuri-(?<version>…)-win-x64-portable\.exe$`);
  - the backup coverage and the `RESTORE.md` lines.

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

Pushing to `main` builds the Windows portable build in GitHub Actions and publishes it to the `latest` release.
