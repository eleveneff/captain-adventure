# Gridiron Blitz — big update plan

Draft. Do not merge. This pull request is the plan only. It does not change game code.

Gridiron Blitz already plays: eight named plays, a dive, an 18-yard side-view camera, Easy / Normal / Hard, and the Harbor Gulls on offense against a rotating visitor. A touchdown resets the ball to the 30. After a catch the receiver runs a short scripted burst (`yac` of 0.65s in `resolveCatch`) and the player does not steer him. The player never picks a club, and never plays defense.

This update turns that arcade drive into a short football game: you pick a club, you call plays, you run after the catch, you march the chains, and when the other club has the ball you play a defender.

## Goals

- The player picks one of the eight invented clubs. Each club has a different mix of speed, power, passing, defense, and kicking, so the same play feels different.
- Players draw a little smaller, and the window shows more of the field, with every helmet still under the top field line.
- On a completion the player steers the receiver until the whistle.
- Downs, distance, first downs, and a moving line to gain work like a real drive. Fourth down can be a go, a punt, or a field goal.
- When the opponent has the ball, the player controls one defender: switch, shade, and tackle. The other defenders keep chasing.
- Coins do not grow. The ticket stays 30. The 3-in-a-row gate still pays 20 once. A miss still teaches and then asks a different practice question for 0 coins. Saves, prizes, fuel, and badges stay.

## What stays

- Invented clubs only. No real league names, logos, or player names. The eight clubs already in `sports-feel.js` stay: Harbor Gulls, Golden Gate Gladiators, Rushmore Rockets, Alamo Outlaws, Gateway Arch Explorers, Monument Minutemen, Liberty Torches, Coastal Coconuts.
- The side-view camera stays. The pictures below are layout studies for the header, the play strip, and the defense buttons. They are not a switch to a top-down field.
- World controls stay W forward, Z back, A left, S right. D stays unused. Arrows keep working. The on-screen E button stays for the world.
- Inside the mini-game, W and Z still choose the lane, S still dashes, C and F still dive. New buttons sit in the 48–72 px range. Shrinking the sprites does not shrink the buttons.
- Easy still opens first. A decent finish opens Normal. A great Normal game opens Hard. That ladder stays on `state.mg.arcade` and does not wipe older fields.
- Original square-wave tones, silent when Sound is off. One blip when a whistle, catch, hike, or tackle begins. No per-frame sound.
- Shake, freeze-frame, and the burst go through the mini-game host (`n.shake`, `n.burst`, `n.sfx`). The football file does not grow its own particle system.
- The world stays hidden while the mini-game is open, and it comes back when the game closes. Outdoor draw calls stay on the world budget. This game is one canvas.

## Builder rules for the implementation

These are the rules the sports builder uses. The current file already follows most of them. The update keeps them.

| Rule | How Gridiron uses it |
| --- | --- |
| Playbook | A few named plays with routes. The CPU offense uses that same book. No free drawing of routes. |
| Reynolds pursuit | `pursue` already leads the ball, holds a reaction timer, and pushes defenders apart when they are inside 1.45 yards. CPU defenders keep that. The player's defender is the one body Reynolds does not drive. |
| Difficulty numbers | Every feel change is a number in the Easy / Normal / Hard table: reaction seconds, catch distance, read chance, speed scale, intercept chance, broken-tackle chance. New skill ratings multiply those numbers. They do not add a second hidden system. |
| Hold-until-window | `CASports.press` stores a hike, throw, tackle, or kick for 100 ms. An early press still fires when the window opens, the way the early-hike test already checks. |
| Edge-triggered SFX | Sound starts on the phase change, then the flag blocks a second blip until the next event. |
| Engine-level juice | Score freeze, screen shake, and confetti stay on the host. |
| Touch targets | Play cards and the new Switch / Shade / Tackle buttons are 48–72 px tall. Phone shots have to show a thumb on each one. |

## Team select

The player picks a club before the first hike. The visitor is the next club in the list, or the club they last faced, stored on `state.mg.arcade.team` and `state.mg.arcade.opp`. Both fields are optional. An old save with neither field plays as the Gulls.

Ratings are 1 to 5. Each club is strong in one or two places and ordinary everywhere else. Nobody leads all five.

| Club | Colors | Speed | Power | Pass | Defense | Kick |
| --- | --- | --- | --- | --- | --- | --- |
| Harbor Gulls | navy `#1e5fa8`, gold `#ffd23f` | 3 | 3 | 3 | 3 | 3 |
| Golden Gate Gladiators | vermilion `#c44b32`, cream `#f0d090` | 2 | 5 | 2 | 4 | 2 |
| Rushmore Rockets | granite `#5e5a54`, cream `#e4dcc8` | 5 | 2 | 3 | 2 | 3 |
| Alamo Outlaws | brown `#8a5a32`, gold `#f0d060` | 3 | 4 | 2 | 3 | 3 |
| Gateway Arch Explorers | steel `#7f949e`, charcoal `#243038` | 3 | 2 | 5 | 2 | 3 |
| Monument Minutemen | navy `#1d3557`, cream `#f4efe2` | 2 | 3 | 3 | 5 | 2 |
| Liberty Torches | green `#1f6e5c`, gold `#f2b43a` | 4 | 2 | 4 | 2 | 3 |
| Coastal Coconuts | brown `#8a542c`, cream `#f7f4ea` | 2 | 3 | 2 | 3 | 5 |

A rating of 3 is today's Gulls. Each step is a small multiplier:

- Speed changes carrier and route speed: 0.90, 0.95, 1.00, 1.06, 1.12.
- Power changes broken-tackle chance: −0.10, −0.05, 0, +0.06, +0.12 added to the difficulty's `broken` value, clamped to 0–0.45.
- Pass changes the catch window (`openAt`): −0.25, −0.12, 0, +0.15, +0.30 yards, and the same steps on throw lead.
- Defense changes CPU reaction time on that club's defenders: +80 ms, +40 ms, 0, −40 ms, −80 ms, and tackle radius by a tenth of a yard per step.
- Kick changes field-goal window and punt distance: −8%, −4%, 0, +6%, +12%.

The visitor's ratings apply when they have the ball and when their defenders chase. Easy still cannot intercept (`intercept: 0`), even for the Minutemen.

![Team select layout. The skill table above is the source of truth for which pips are filled.](football-plan/team-select.jpg)

## Controls

World keys do not change. Inside the canvas:

| Action | Offense | Defense | Touch |
| --- | --- | --- | --- |
| Pick a play | 1–4, or tap a card | The CPU calls the play. The banner names it on Easy. | Cards 48–72 px tall |
| Run page / pass page | 6 | — | A page button in the strip |
| Hike / throw | Space, Enter, or the action button | — | Hike / Throw, 64 px |
| Lane | W or up, Z or down | W or up, Z or down shade the man | Shade up / Shade down, or the stick |
| Dash | S or right | — | Dash, 56 px |
| Dive / tackle | C or F | C or F | Tackle, 64 px |
| Switch man | X cycles receivers before the throw | X cycles defenders | Switch, 64 px |
| Difficulty | 5, only among opened levels | same | The Easy / Normal / Hard chip |
| Unused | D does nothing | D does nothing | No D button |

Arrows match the lane and the dash. A missed dive still has today's recover pause so mashing C is not a free tackle.

## Drive and rules

The field stays 100 yards. The ball is spotted where the whistle blows. It does not jump back to the 30 except after a score or a turnover that gives the other club the ball inside their 30.

- First and 10. The gold chain is the line to gain. A gain past that chain is a first down, the chain moves 10 yards, and the down returns to 1.
- Second, third, and fourth count when the play ends short of the chain.
- Out of bounds and an incomplete pass stop the clock and keep the spot. A sack spots the ball at the quarterback.
- Crossing the goal line is a touchdown, 6. The extra point is the existing field-goal meter from the 2-yard line, worth 1. Two-point tries wait for a later update.
- Fourth down, on offense: three cards, Go, Punt, and Field goal. Field goal is offered inside the opponent 35. On Easy the suggested card is already highlighted and the player confirms it. Normal and Hard leave the highlight on Go until the player moves it.
- A punt uses one timing meter, the same shape as the field-goal power meter. Distance comes from the kick rating and where the needle stops. A touchback spots the ball at the 20.
- A made field goal is 3. A miss gives the other club the ball at the spot.
- A safety is 2, and the other club receives a kickoff from the 20. Kickoff is a short automatic play, not a new mini-game: the returner takes it out to between the 20 and the 35, then the drive starts.
- Change of possession flips the clubs. The player is now on defense until they get the ball back.

Football points on the scoreboard are not coins. See the coin table.

### Clock

Two quarters of 2:00. The clock runs during a live play and for a few seconds of the play call. It stops on an incomplete pass, a player stepping out, a score, and a change of possession. In the last 0:30 of the second quarter the play-call pause shrinks and the CPU offense hurries. The session is over at 0:00, or earlier if the player exits. Ending the session does not delete the save.

### After the catch

Today's scripted burst becomes steering. On a completion the receiver is the ball carrier. W and Z change his lane, S dashes, C dives. Reynolds defenders keep chasing. The play ends on a tackle, a step out of bounds, or a score. A catch in a crowd can still be broken up on the numbers already in the difficulty table.

### Defense

The player owns one defender, marked with the gold ring and the word YOU. X or Switch moves the ring to the next defender, preferring the one nearest the ball. W and Z shade. C or F is the dive, with the 100 ms buffer. The rest of the defense still uses Reynolds pursuit, including the separation force so they do not stack on the player.

On Easy, 25% of the controlled defender's velocity blends toward the ball so a young player can finish a tackle. Normal uses 10%. Hard uses 0. The CPU offense calls from the same eight plays. Easy shows the play name before the snap. Normal and Hard show it at the snap.

![Offense layout study: down and distance, both chains, four play cards. The shipped view stays the side camera, with a wider window.](football-plan/offense-layout.jpg)

![Defense layout study: the controlled defender is marked YOU. Switch, Shade, and Tackle stay large enough to tap.](football-plan/defense-layout.jpg)

## Camera and scale

Today the window is 18 yards (`YARDS = 18`, about 53 px per yard) and `drawPlayer` uses scale 1.65. Sideline helmets were clipping the header until `sy` dropped the formation. That clearance stays.

- Window becomes 22 yards, about 44 px per yard. That is more grass between the line of scrimmage and the first-down line without turning the players into dots.
- Sprite scale becomes 1.38. That is a little smaller, not a new art style.
- The gold ring and the arrow stay on the ball carrier, and on YOU in defense.
- `sy` is retuned so the helmet top and the arrow tip sit at least 8 px under the top field line in the pick, run, pass, yards-after-catch, and defense frames. The 2026-11-28 lesson still applies.
- A touchdown eases the camera to the goal line before the replay.
- End-zone names use the fitted label so a long name does not clip.

## Instant replay, halftime, and a small cup

- A score stores about three seconds of positions at 10 samples a second. The replay draws those samples with the same `draw` function, then the player taps Next or waits. No video file. Skipping the replay pays nothing and costs nothing.
- Halftime asks a set of at least 3 questions. A miss shows the teach-it and a different practice question. The practice pays 0. The set remembers the prompt, not only the id, so the practice item cannot be the same question. If the pre-game gate has not yet paid its 20, this set is that gate and pays 20 once. If the gate already paid, halftime pays 0.
- A cup is three games against the next three clubs. Progress lives on `state.mg.arcade.cup` and is optional. Winning the cup sets one badge. It pays 0 coins. Quitting a cup game keeps the coins the player already had.

## Learning and coins

| Event | Coins |
| --- | --- |
| Gridiron ticket | 30, unchanged |
| 3-in-a-row gate, once per the usual rule | 20 |
| A miss, the teach-it, and the practice question | 0 |
| Halftime set after the gate already paid | 0 |
| Football scoreboard points | 0 by themselves |
| End-of-game bonus | `min(10, floor(football points / 3))`, then the existing daily cap of 30 |
| Cup win | 0, plus one optional badge |
| Punt, field goal, replay, team select | 0 |

The per-play cap stays 10 and the daily cap stays 30. Derby and Field Goal Kicker keep their own tickets (30 and 10) and their own bonuses. This plan does not retune them.

New save fields:

- `state.mg.arcade.team` — chosen club id, default `gulls`
- `state.mg.arcade.opp` — visitor id
- `state.mg.arcade.cup` — `{ played, wins, badge }` or absent

`ensureArcade` creates missing objects and does not rewrite `score`, `badges`, `prizes`, `fuel`, or `mg.best`.

## Phases and tests

Each phase is its own commit on the implementation branch. Shots are reviewed at full size before the next phase starts. Heavy sweeps run one game at a time.

### 1. Scale and camera

Change the window to 22 yards and the sprite scale to 1.38. Retune `sy`. No rule changes.

- `node tests/arcade.mjs`: helmet top for pick, run, pass, and a sideline route stays on the grass. Add the same check for scale 1.38.
- `node tests/arcade-play.mjs`: real keypress hike, and a tap on play card 1. Shots `fb-shot-pick.png`, `fb-shot-run.png`, `fb-shot-pass.png`, `fb-shot-phone.png`.
- Look at the phone shot and confirm every new or old button is at least 48 px.

### 2. Team select and skills

Add the ratings and the picker. Gulls vs Gladiators is the default pair.

- A Rockets ball carrier, same seed and same dive, gains more yards in two seconds than a Gladiators ball carrier.
- An Explorers catch window is wider than an Outlaws catch window at the same difficulty.
- An old save with coins 77, a badge, a yacht, and fuel 0.8 still has those after `ensureArcade`.
- Shot `fb-shot-teams.png` shows eight clubs and five skill marks that differ by club.

### 3. Downs, chains, and fourth down

Remove the automatic return to the 30 after a short gain. Spot the ball. Move the chain on a first down.

- A 9-yard gain on 1st and 10 leaves 2nd and 1 at the new spot.
- A 10-yard gain resets to 1st and 10.
- Fourth down short of the chain offers Go, Punt, and, inside the 35, Field goal.
- After a touchdown the other club starts a drive. The player's club is on defense.
- Shots `fb-shot-1st-10.png`, `fb-shot-chains.png`, `fb-shot-fourth.png`.

### 4. Yards after the catch

- A scripted test completes a slant and then holds Z. The receiver's lane changes. Today's test that only checks "ball in the air" still passes.
- A tackle during that run ends the play at that spot and sets the next down.
- Shot `fb-shot-yac.png`.

### 5. Defense

- With the opponent in possession, X changes the YOU marker and W moves that defender.
- C within 100 ms of contact tackles on Easy. A C that is early by 80 ms still counts. A C that is early by 400 ms does not.
- The other defenders stay at least 0.5 yards apart, the current stack test.
- Key test and a touch test on Switch and Tackle. Shots `fb-shot-defense.png`, `fb-shot-phone-defense.png`.

### 6. Punts, kicks, clock, replay, halftime, cup

- The field-goal meter from `fieldgoal.js` is called for the extra point and the field goal. A new meter is not invented beside it.
- A punt needle in the middle travels farther than a needle at the edge, for the same club.
- The clock stops on an incompletion and runs during a running play.
- Replay samples exist after a score and the skip button leaves the score unchanged.
- Halftime: 3 questions, a wrong answer shows a teach-it, the next prompt differs, coins do not move if the gate already paid.
- A cup win adds the badge and leaves `score` unchanged.
- Shots `fb-shot-punt.png`, `fb-shot-fg.png`, `fb-shot-replay.png`, `fb-shot-halftime.png`.

The full suite (`tests/arcade.mjs`, `tests/v50.mjs`, `tests/v50-qc.mjs`, `tests/v50-gfx.mjs`, `tests/v50-final.mjs`, `tests/v51.mjs`, `tests/liberty-controls.mjs`, `tests/liberty-depth.mjs`, `tests/cruisn.mjs`, `tests/smoke.mjs`, `tests/sea-spread.mjs`, `tests/lair.mjs`, `tests/lh-view.mjs`, `tests/arcade-play.mjs`) runs again before the implementation asks to merge. Derby and Field Goal Kicker tests stay green.

## Risks

- Smaller sprites can hide the ball carrier. The gold ring and the arrow stay, and phase 1 stops if the pick frame is hard to read.
- A wider window can push a sideline helmet into the header again. The helmet test is the gate for phase 1.
- Defense can feel unfair if Reynolds and the player pile onto one runner, or if the player can never catch a fast club. The Easy assist and the separation force are the first knobs, before any new move is added.
- A long drive plus defense can run past a child's patience. Two short quarters and a skip on the replay are the bound. If a playtester cannot finish a quarter, the next change is a shorter clock, not more plays.
- Mapping football points straight onto coins would blow the daily cap. The bonus is capped at 10 and still sits under the daily cap of 30.
- The layout studies are top-down. Building that camera would throw away the side-view sprites, the end-zone labels, and the helmet lesson. The implementation stays side-view.
- Save migration that rewrites `score` or `prizes` is a failed test, not a follow-up.

## Open questions for John

Recommended answers are marked.

1. Who does the player control when the ball changes hands?
   - A. Both sides. Offense when your club has the ball, one defender when they have it. Recommended.
   - B. Offense only. Defense is a separate ticket and a later update.
   - C. The player picks a side at the kickoff and the other side is the CPU for the whole game.

2. How long is one game?
   - A. Two quarters of 2:00, with the clock stopping on incompletions, scores, and a change of possession. Recommended.
   - B. Keep the current 90-second arcade timer and play drives until it ends.
   - C. Four quarters with a full play clock.

3. What is a win worth in coins?
   - A. The ticket stays 30. The gate stays 20 once. The end bonus is football points divided by 3, capped at 10, and still under the daily cap of 30. A cup pays 0 coins. Recommended.
   - B. Each touchdown adds coins on the spot.
   - C. Each cup win pays a purse on top of the gate.

4. What happens at halftime?
   - A. Three questions. If the pre-game gate has not paid yet, this set is that 20-coin gate. If it already paid, halftime pays 0. A miss teaches and practices for 0. Recommended.
   - B. Halftime replaces the pre-game gate and is the only paid set.
   - C. Halftime pays another 20.

5. What does Easy do on fourth down?
   - A. Highlight punt, or field goal inside the 35, and wait for the player to confirm. Normal and Hard start on Go. Recommended.
   - B. The CPU always punts. The player never sees fourth down.
   - C. Fourth down is always a go. Punts wait.

6. Is the three-game cup in this update?
   - A. Yes. Three games, one optional badge, 0 extra coins, and the cup can be ignored. Recommended.
   - B. Leave the cup out. Ship teams, drives, and defense first.
   - C. An eight-game season that pays coins for each win.
