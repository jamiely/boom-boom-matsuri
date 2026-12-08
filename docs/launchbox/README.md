# Boom Boom Matsuri — LaunchBox / Big Box media

Media for the LaunchBox "Arcade" platform, made from the game itself by
`node scripts/launchbox-media.mjs` (default: the `latest` release; `--ref .` for this checkout,
`--art-only` to recompose the logo and posters from the screenshots here). `SOURCE.txt` names the captured commit.

The folders mirror LaunchBox's own, and files are named `<Title>-01` so LaunchBox matches them to the game
titled exactly **Boom Boom Matsuri**. To install or restore, close LaunchBox and Big Box, then copy `Images/` and
`Videos/` over your LaunchBox installation directory.

Requires installed dependencies (Playwright's Chromium) and ffmpeg. Captures at 1050 × 1680 with `?autoplay=1`:
the autoplay bot plays Yakisoba Toss-Up at Lunch through the real judge, picked with the same taps and holds a
player uses. The gameplay still is taken 40 s into the song. The video is a fresh run cut from the song's start,
encoded as 30 seconds of silent H.264 at 720 × 1152.

Artwork uses the title screen's lettering: the bundled Dela Gothic One, inked `#2b1533`, BOOM BOOM in red
`#ff4f5e` and MATSURI in lantern gold `#ffd166`, on festival night `#2a2470`. “BANG A DRUM TO COOK!” is the title
screen's own prompt. The box front shows the highway's drums at the hit line and the chef.

Outputs: six PNGs in `Images/Arcade/` (Game Title, Gameplay, Clear Logo, Box - Front, Banner, Fanart - Background),
and `Videos/Arcade/Boom Boom Matsuri-01.mp4`. `--art-only` leaves captured screenshots, video and provenance untouched.
