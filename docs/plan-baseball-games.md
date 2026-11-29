# Baseball games — plan

Draft. Do not merge. This branch is the plan and the layout studies only. It does not add a playable game.

Home Run Derby already plays: four pitches, a wind-up tell, bat aim, a timing window, and Easy / Normal / Hard. It is a derby. Anything short of a home run is an out. There is no inning, no scoreboard, no fielder, and no second team. The picture is a flat diamond. The 2026-11-28 lesson still applies: a flat diamond reads as a diagram.

This update adds a short baseball game beside the derby, and a graphics pass both modes can share. John locked the shape on Nov 29. The decided rules are in the next section.

## Goals

- The player can pick Home Run Derby or a 3-inning game. Derby rules stay. The game is a real half-inning loop: outs, strikes, balls, baserunners, and a final card.
- The player bats, pitches, and controls the fielder nearest the ball. The computer runs the other fielders and every baserunner.
- The player picks one of the eight invented clubs. Each club has a different mix of power, contact, speed, pitching, and defense.
- ISEE questions appear only in the pre-game 3-question gate. A perfect set pays 20 once, under the existing rule. A miss teaches, then asks a different practice question for 0 coins. The game itself pays 0, including runs and home runs.
- The picture grows up: a small stadium and an instanced crowd, rounder players with a swing and a pitch, a ball trail, three camera angles, and a field with mowed stripes, dirt, chalk, bases, and a mound.

## Decided on Nov 29

1. A game is 3 innings for now. Not nine.
2. The player bats and pitches, and controls the fielder nearest the ball. The computer handles the other fielders and the baserunning.
3. Team select uses several made-up clubs with different strengths, the same idea as football. No real league names, logos, or player names.
4. Questions stay in the pre-game gate. Games pay 0 coins.
5. All four graphics jobs are in this update: stadium and crowd, rounder players and animations, ball trail and TV cameras, and field detail.

## What stays

- Invented clubs only. The eight clubs in `sports-feel.js` stay: Harbor Gulls, Golden Gate Gladiators, Rushmore Rockets, Alamo Outlaws, Gateway Arch Explorers, Monument Minutemen, Liberty Torches, Coastal Coconuts.
- Derby stays a derby. Its ticket stays 30. Its bonus stays `score / 2.5`. Its best score stays on `state.mg.best.baseball`. This plan does not retune Gridiron or Field Goal Kicker.
- World controls stay W forward, Z back, A left, S right. D stays unused. Arrows keep working. The on-screen E button stays for the world.
- Easy still opens first. A decent finish opens Normal. A great Normal game opens Hard. Derby keeps that ladder on `state.mg.arcade.diff.baseball`. The new game uses its own key, so a derby unlock does not skip a game level and a game unlock does not skip a derby level.
- Original square-wave tones, silent when Sound is off. One blip when a pitch, swing, catch, or out begins. No per-frame sound.
- Shake, freeze-frame, and the burst go through the mini-game host (`n.shake`, `n.burst`, `n.sfx`). The baseball file does not grow its own particle system.
- The world render stays skipped while a mini-game is open (`window.__MG_OPEN`), and it draws again when the game closes. Outdoor draw calls stay on the world budget.

## Builder rules

These are the sports rules the arcade skill already uses on Gridiron and the derby. The game keeps them.

| Rule | How the game uses it |
| --- | --- |
| Playbook | Four named pitches, the ones Derby already has: fastball, changeup, curve, slider. The CPU pitcher uses that same book. No free-drawn pitch. |
| Reynolds pursuit | CPU fielders lead the ball, wait out a reaction time, and push apart when they are inside 1.45 yards. The fielder marked YOU is the one body Reynolds does not drive. |
| Difficulty numbers | Every feel change is a number in the Easy / Normal / Hard table: swing window, pitch movement, fielder reaction, runner speed, error chance. Club ratings multiply those numbers. They do not add a second hidden system. |
| Hold-until-window | `CASports.press` stores a swing, a pitch, or a throw for 100 ms. An early press still fires when the window opens. |
| Edge-triggered SFX | Sound starts on the phase change, then the flag blocks a second blip until the next event. |
| Engine-level juice | Contact freeze, screen shake, and confetti stay on the host. |
| Touch targets | One control set. Cards and buttons are at least 48 px tall and at most 72 px, and the shipped Gridiron bar's 60 px floor is the minimum to copy. Portrait uses a D-pad cross. Landscape keeps one row. |

### Performance

From the graphics skill and the three.js notes in `docs/LESSONS.md`:

- The crowd is one `InstancedMesh` with one atlas. Stands, seats, and repeated flags are merged or instanced. They are not one draw each.
- Players stay rounded and N64-like. No stray boxes. Textures stay 512–1024 px. The pixel ratio stays capped on a tablet.
- Call `dispose()` on the stadium, the crowd, and the trail when the mini-game closes.
- Count draws with `renderer.info`. While the game is open the host world reports 0 draw calls, the same check Gridiron already has.
- The iPad target is at least 55 fps on the playthrough, measured the way `tests/arcade-play.mjs` already measures the tablet loop.
- `tests/budgets.json` does not exist yet. The first live stage records the baseline (draws and triangles for the pitch view and the follow view). Each later live stage fails if either number is over 120% of the baseline recorded at the start of that stage. The baseline is refreshed from the live build after the stage is green, then the next stage uses the new number. That is the RPG tutor's 120% cap.
- New crowd slots, chalk marks, and seat scatters use their own RNG stream (`CASports.rng` with a fixed salt such as `seed ^ 0xB411`). Adding a later prop must not move the seats or the chalk that already shipped.

### Code health

- Long browser sweeps run under `nohup`, one suite at a time, with the log kept. Do not start `arcade-play` beside another puppeteer run.
- Derby timing numbers stay in `homerun.js` (`WINDOWS`, `KINDS`, `DURS`). The game reads those exports. It does not copy the table into a second file.
- A new module `ballgame.js` owns innings, fielding, and baserunning. `homerun.js` stays the derby. Both use `CASports` for press, decay, clubs, and blips.
- Tests step the real sim. A screenshot is not a test. Heavy shots run after the unit checks, one game at a time.

## Game flow

1. The baseball card offers two modes: Derby and Game. Derby is today's game, unchanged.
2. Game opens team select, then the existing 3-question gate if it is due. The gate is the only ISEE set in this mode. There is no question between innings.
3. The player's club bats in the bottom of each inning. The computer bats in the top. Three innings, then the final card.
4. A half-inning is three outs. A plate appearance is balls, strikes, and a ball in play. Four balls are a walk. Three strikes are an out. A foul with two strikes stays at two strikes.
5. The scoreboard shows the inning, the half, outs, the count, and both clubs' runs. Football-style: those runs are not coins.
6. The final card names the two clubs and the score, says the game paid 0, and returns to the world. It does not offer a rematch that skips the ticket.

The player's club is the home club for this 3-inning game so the last at-bat can matter. That is a recommendation so the builder does not stall. It is not a new mode.

![Team select layout. The skill table below is the source of truth for which pips are filled. The picture is a study, not the live pip count.](baseball-plan/team-select.jpg)

## Team select

Same eight clubs, same colors, baseball ratings instead of the football five. A rating of 3 is today's Gulls. Nobody leads all five.

| Club | Power | Contact | Speed | Pitch | Defense |
| --- | ---: | ---: | ---: | ---: | ---: |
| Harbor Gulls | 3 | 3 | 3 | 3 | 3 |
| Golden Gate Gladiators | 5 | 2 | 2 | 2 | 4 |
| Rushmore Rockets | 2 | 3 | 5 | 3 | 2 |
| Alamo Outlaws | 4 | 3 | 3 | 2 | 3 |
| Gateway Arch Explorers | 2 | 5 | 3 | 3 | 2 |
| Monument Minutemen | 3 | 2 | 2 | 3 | 5 |
| Liberty Torches | 2 | 4 | 4 | 3 | 2 |
| Coastal Coconuts | 3 | 2 | 2 | 5 | 3 |

Each step is a small multiplier, the same shape as `CASports.skill`:

- Power changes exit speed: 0.90, 0.95, 1.00, 1.06, 1.12.
- Contact changes the batter's timing window: −20 ms, −10 ms, 0, +12 ms, +24 ms.
- Speed changes runner speed and the player's first step on a ball: 0.90, 0.95, 1.00, 1.06, 1.12.
- Pitch changes movement on the curve and the slider, and how tight the CPU batter's window is against that pitcher: 0.92, 0.96, 1.00, 1.06, 1.12.
- Defense changes CPU fielder reaction: +80 ms, +40 ms, 0, −40 ms, −80 ms.

The visitor's ratings apply when they bat and when their fielders chase. An old save with no baseball club plays as the Gulls against the Gladiators.

## Pitching

When the computer bats, the player pitches.

- Pick one of the four pitches, then aim. Aim is the same high / low and in / out the derby already uses (W/Z and A/S, or the arrows).
- The pitch durations stay `DURS` in `homerun.js`. Curve and slider still break late, the way `spot()` already does.
- Space or the Pitch button releases it. A press up to 100 ms early still counts.
- The CPU batter uses the difficulty window. Easy swings late and chases less. Hard swings in the perfect band more often and punishes a pitch over the middle.
- A ball in the dirt or well off the plate is a ball. Three swinging strikes or a called third strike is an out. Easy shows the pitch name before the wind-up. Normal and Hard show it as the ball leaves the hand.

![Center-field pitch layout. Four pitch cards, the count, and both scores. The live camera sits in center field. The slider mark in the study is a plain ball and arrow, not a brand.](baseball-plan/pitch-cam.jpg)

## Batting

When the player's club bats, the computer pitches from the same four-pitch book, varied so a game sees more than fastballs.

- The wind-up tell stays on Easy, the way Derby already reveals high/low and in/out.
- The swing is timing plus aim. The windows stay `CAHomeRun.WINDOWS`. Contact rating widens that window. A bad aim still knocks a perfect swing down one grade, the way `qualityOf` already does.
- Space or Swing, buffered 100 ms. A take is not a strike by itself. A pitch in the zone that is taken is a called strike. A pitch out of the zone that is taken is a ball.
- Power (the derby's 6 key) still makes a harder, tighter swing. Contact rating does not stack a second power bonus on top of that.
- Fair contact puts the ball in play. A popup, a ground ball, and a fly are chosen from exit speed, the aim error, and the pitch. A home run clears the wall. Derby's "anything short is an out" rule does not apply here.

## Fielding

On contact the camera leaves the plate and follows the ball.

- YOU is the fielder nearest the ball at the moment it is hit, then again whenever the player taps Switch. The gold ring and the word YOU mark that fielder.
- The D-pad, or W/Z and A/S, moves YOU. Arrows match. D does nothing.
- A catch happens when YOU, or a CPU fielder who has finished reacting, is within the catch radius when the ball arrives. A catch on a fly is an out. A ground ball is a throw.
- Throw picks a base: 1, 2, 3, or Home, or four buttons. The ball travels to that base. If the runner has not arrived, it is an out. If the runner beat the throw, it is safe. Easy can highlight the lead base and wait for a confirm, the same idea as Easy fourth down. Normal and Hard do not highlight one.
- The other fielders use Reynolds pursuit: lead the landing spot, wait out the defense rating's reaction, and stay at least 0.5 yards apart. They do not all run to the ball and leave the bases empty. One covers the bag the play is most likely to use. The rest hold.

![Follow-cam layout. The trail marks the ball. YOU is the fielder nearest it. The other fielders stay on the grass.](baseball-plan/hit-follow.jpg)

## Baserunning

The computer runs the bases for both clubs. The player does not steer a runner in this update.

- A walk sends the batter to first and moves a forced runner.
- A single sends the batter to first. A runner on second scores on Easy and Normal. On Hard that runner holds if the ball is in front of him.
- A ball in the air holds the runners until it is caught, then they tag. A dropped fly lets them run.
- Two outs and a ground ball sends the runners. Fewer than two outs, a ground ball to the drawn-in side holds them.
- No steals, no balks, and no bunts in this update. Those wait so the first game stays readable.
- Speed rating scales the runner. Defense rating does not.

## Difficulty

| | Easy | Normal | Hard |
| --- | --- | --- | --- |
| Swing window | Derby easy | Derby normal | Derby hard |
| Tell | Shown | Hidden | Hidden |
| CPU contact | Late, fewer chases | The table | Tighter, more barrels |
| Fielder reaction | +80 ms on top of the club | The club only | −40 ms on top of the club |
| Throw hint | Lead base highlighted | None | None |
| Runner | Scores from second on a single | Same | Holds if the ball is in front |

Easy still cannot turn a routine ground ball into a magic error. Hard can boot one ball in a game, not one ball in an inning.

## Touch

One pad for the whole game. The host does not keep a second row of canvas buttons on a touch device. Gridiron's rule stands: `body.touch` hides the in-canvas Switch row.

| Moment | Left | Right |
| --- | --- | --- |
| Pitch select | D-pad aims the pitch | Pitch type, then Pitch |
| Swing | D-pad aims the bat | Swing, and Power |
| Ball in play | D-pad moves YOU | Throw bases, and Switch |

Portrait (phone 390×844 and iPad 768×1024) puts the D-pad in a cross: up on top, left and right in the middle, down at the bottom. The action buttons stack on the right. Landscape (phone 844×390 and iPad 1024×768) keeps one row in the corners so the field stays at least 70% of the height. Buttons stay inside the viewport. Sprites stay at least 24 px inside the viewport on all four sizes, the same margin test as Gridiron r5.

![Phone portrait study. One pad: a D-pad cross on the left, Pitch and Aim on the right. Letters on caps in the picture are not part of the design.](baseball-plan/phone-controls.jpg)

## Graphics

The four jobs John named, in one pass, shared with the derby where it helps.

- Stadium and crowd. A small original park. No real stadium name and no league mark. The crowd is instanced. The derby's pitch view uses the same stands so the two modes match.
- Players. Rounder bodies, a wind-up, a release, and a swing. The poses are a few frames in the canvas draw, not a new animation package. Numbers are invented. No cap letter that reads as a pro club.
- Ball trail and cameras. A short dotted trail, one extra draw, cleared when the ball is dead. Three cameras: center field for the pitch, a follow cam when the ball is in play, and a replay of a home run. The replay stores about three seconds at 10 samples a second and redraws them, the way Gridiron replays a score. No video file. Skip pays nothing.
- Field. Mowed stripes on the grass, a dirt infield, chalk, three bases, home plate, and a mound. The stripes are a shader or two materials, not a texture per stripe.

![Home-run replay layout. Stripes, dirt, chalk, an instanced crowd, and a trail. The live button says Next. It is not a keyboard prompt.](baseball-plan/hr-replay.jpg)

The pictures are layout studies. The skill table is the source of truth for the pips. A mark in a picture that looks like a brand does not ship.

## Learning and coins

| Event | Coins |
| --- | --- |
| Derby ticket | 30, unchanged |
| Game ticket | 30, the same baseball ticket, once per game |
| 3-in-a-row gate, once per the usual rule | 20 |
| A miss, the teach-it, and a different practice question | 0 |
| Any question during an inning | None are asked |
| A run, a hit, a strikeout, or a home run in the game | 0 |
| End-of-game bonus for the game | 0 |
| Derby end bonus | Unchanged, `score / 2.5` |
| Team select, replay, final card | 0 |

The per-play cap stays 10 and the daily bonus cap stays 30 for the games that still pay a bonus. This game does not add a purse and does not add a cup.

## Save and back-compat

`ensureArcade` already keeps `mg.best`. Derby best scores stay on `state.mg.best.baseball`. The game must not write that field.

New fields are optional. An old save that lacks them still opens:

- `state.mg.arcade.ballclub` — chosen club id for the game, default `gulls`
- `state.mg.arcade.ballopp` — visitor id, default `gladiators`
- `state.mg.arcade.diff.ballgame` — `easy`, `normal`, or `hard`
- `state.mg.arcade.open.ballgame` — `{ normal, hard }`, both false until earned

`diff.baseball` and `open.baseball` stay the derby ladder. `ensureArcade` creates missing objects and does not rewrite `score`, `badges`, `prizes`, `fuel`, or `mg.best`.

## Shared kit

- `CASports.press`, `decay`, and `take` for the 100 ms buffer.
- `CASports.CLUBS` and `club()` for colors and ids. Baseball ratings live next to the football ones as a second table, not as renamed football pips. Football's speed and power numbers stay what Gridiron ships.
- `CASports.audio.blip` for tones. Silent when Sound is off.
- `CAHomeRun.WINDOWS`, `KINDS`, and the pitch `spot()` math. The game calls them. It does not fork them.
- Host `n.shake`, `n.burst`, `n.sfx`, and the single touch pad. `onOpen` sets `window.__MG_OPEN`. `onClose` clears it. The world loop still must not return early, or the world never unhides. That is the v50 lesson.

## Phases and tests

Each phase is its own commit on the implementation branch. This plan branch does not do them. Shots are reviewed at full size before the next phase. Long runs use `nohup`. One suite at a time.

### 1. Mode, teams, and the gate

Derby and Game on the baseball card. Team select uses the table above. The gate is the existing one.

- A Gulls vs Gladiators game stores `ballclub` and `ballopp` and does not change `mg.best.baseball`.
- An old save with coins 77, a badge, a yacht, and fuel 0.8 still has those after `ensureArcade`.
- The gate still pays 20 once, and a miss still pays 0 and shows a different practice prompt.
- Shot `bb-shot-teams.png`.

### 2. Three innings, pitching, and batting

Scoreboard, count, and outs. No fielders yet: a ball in play is a scripted hit or out so the inning loop can be tested.

- Three strikes are an out. Four balls are a walk. A foul on two strikes does not become strike three.
- Three outs flip the half. After the bottom of the third, the final card shows and adds 0 coins.
- A 100 ms early swing still swings. A swing 400 ms early does not.
- The CPU pitcher uses at least three different pitch ids across nine batters of one seed.
- Shots `bb-shot-pitch.png`, `bb-shot-swing.png`, `bb-shot-final.png`.

### 3. Fielding and throws

- On a fly ball, YOU is the fielder closest to the landing spot.
- Switch moves YOU to the fielder nearest the ball.
- A catch in radius is an out. A throw that beats the runner is an out. A throw that loses is safe.
- CPU fielders stay at least 0.5 yards apart.
- Shots `bb-shot-fly.png`, `bb-shot-throw.png`.

### 4. Baserunning

- A single with a runner on second scores that runner on Easy and holds him on Hard when the ball is hit in front of him.
- A caught fly does not let a runner leave early.
- No steal control is bound. D still does nothing.

### 5. Graphics, cameras, and the budget

- Pitch view, follow view, and a home-run replay. The replay skip does not change the score or the coins.
- Crowd draw count stays inside the baseline. The first green playthrough writes `tests/budgets.json`. The next graphics commit fails if draws or triangles exceed 120% of that file.
- New seats use the salted RNG. Re-running the same seed puts the same spectator in the same seat.
- While the game is open, the host world reports 0 draw calls.
- The iPad loop measures at least 55 fps.
- Shots `bb-shot-stadium.png`, `bb-shot-replay.png`.

### 6. Touch and the playthrough

- `tests/baseball-play.mjs` (or a new block in `tests/arcade-play.mjs`) drives a real keypress pitch, a real tap on a pitch card, a swing, a ball in play, a throw, three outs, and the final card.
- The same run checks the four sizes: 390×844, 844×390, 768×1024, and 1024×768. Portrait shows the D-pad cross. Landscape shows one row and a field at least 70% of the height. Every sprite's box sits at least 24 px inside the viewport. Buttons sit fully on screen.
- Shots `bb-shot-phone.png`, `bb-shot-phone-land.png`, `bb-shot-ipad.png`, `bb-shot-ipad-portrait.png`.

Before anyone asks to merge the implementation, the existing suites run again: `tests/arcade.mjs`, `tests/arcade-play.mjs`, and the world suites those files already sit beside. Derby tests stay green, including the perfect-swing home run and the saved best.

## Risks

- A full stadium can blow the tablet budget. The instanced crowd and the 120% cap are the gate. If the first playable view is already under 55 fps, the next change is fewer seats, not a lower fps target.
- Sharing Derby's timing table is the point. Copying it would let the two modes drift. The game imports `WINDOWS` and `KINDS`.
- Letting the player run the bases and field at the same time is a second control set. This update does not do that. Baserunning stays AI.
- Mapping runs onto coins would break the daily cap. The game pays 0. Derby's bonus stays on the derby only.
- The layout studies are not a camera spec down to the inch. The live pitch camera is center field. A picture taken from just behind the pitcher is still the pitch layout, not a license to invent a third view.
- A cap letter or a swoosh in a mockup is not a logo to ship.
- Save code that writes `mg.best.baseball` or `score` during team select is a failed test, not a follow-up.

## Open questions

Answered Nov 29. Nothing here is still open. The recommendations inside the flow (home club bats last, no steals yet, the game ticket stays 30, the game and the derby keep separate difficulty ladders) are so the builder does not stall. They do not add coins or questions.
