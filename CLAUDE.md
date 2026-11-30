# Tarquin Coolpro Loader Hub

A single-file PWA used by the loader crew at Tarquin Coolpro. GitHub Pages serves `main`, so **every push to main goes live on every crew phone right away.**

Files: `index.html` (the whole app: HTML, CSS, one global script), `config.js`, `sw.js` (service worker), `manifest.webmanifest`, and the icons `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`.

## Release process (every change to the app)

1. Work directly on `main`. Don't use branches.
2. Bump `const V="tclo-vNN"` in `sw.js` by one. Each release gets exactly one new number.
3. Check for duplicate function names. Everything is in one global script, so a reused name silently replaces the earlier function. (A second `hm()` in v37 broke the time chips until v41.)
   ```
   grep -o 'function [A-Za-z_$0-9]*(' index.html | sort | uniq -d
   ```
   This must print nothing.
4. Test offline (see below), then show the lead what changed and **ask before committing and pushing.**
5. Commit with a message like `vNN: short description`, then push. Retry if the push hits a connection reset.
6. Poll the live service worker until it shows the new version:
   ```
   curl -s "https://cam2024official-dotcom.github.io/load-log/sw.js?x=$RANDOM" | grep -o 'tclo-v[0-9]*'
   ```
7. Remind the lead to close and reopen the app on each phone.

Changes that aren't app files (like this one) don't need a version bump.

## Testing: never touch the live Firebase

Copy `index.html` and `config.js` into a temp folder. Write a `stub.js` that sets `window.__DL` to a fake Firebase (setCode, exists, createMeta, subscribe, onConn, newId, set, update, remove) that keeps its data in sessionStorage, and put a crew PIN in localStorage. Load it after config.js:

```
sed 's|<script src="config.js"></script>|<script src="config.js"></script><script src="stub.js"></script>|' index.html > tmp/index.html
```

Serve the folder on localhost and drive it in a browser: a PowerShell HttpListener on Windows, or `python3 -m http.server` on Linux.

## Rules

- **Never write any PIN into code, commits, or chat.** The hidden Admin login stores only `ADMIN_HASH`, and the backup lead PIN only `LEAD_HASH` (`pinHash("Backup lead", pin)`, v79). PINs are checked in browser code, so they're casual protection only.
- **Never auto-fill acid from the ticket.** The acid tower runs short or over, but water is almost always exact. Water = ticket gallons × the water ratio; acid = scaled gallons − ticket water. CableShield chemicals use their exact ticket amounts and come off first. With no ticket gallons, fall back to the ratio split.
- **J2 loads** (v93) use the original CableShield batch: 36% acid + water + Y007 only (100% = 39.2% acid, 2.74% Y007, rest water; 33% is a third of that). They're stored as prod `j100` / `j33` in `CSB` (with `d` for the acid/water split instead of a 15% HCl step); the order form shows CableShield 100% / 33% plus a J2 tick box (`J2OF`, `J2B`, `j2Key`). Use `csD(k)` for a CableShield product's acid/water split, never `DIL[CSB[k].hcl]`.
- The menu Load Weight page reuses `finSplit` / `csChems` / `ticketWater` from the end-of-load window, so changes to that math affect both.
- The Help page's pictures (`figure.hx`) are frozen copies of real app markup. When a layout they copy changes, update the matching picture too.
- Style (industrial look since v64): Barlow Condensed for headings, titles, buttons and big numbers (`--display`, often uppercase with letter-spacing), Barlow for body text (`--body`). Charcoal header (`--head`) with a solid safety-orange stripe, steel-gray backgrounds, white cards (near-black in Dark), safety-orange buttons and highlights (`--acc`, `--brand`). Small corner radii, thin borders. The look lives in one block at the end of the `<style>` ("Industrial look (v64)"); change colors through its tokens, not one-off hex values. Status tags keep their own colors: NM yellow, Third Party purple, CS red, HAL orange, Management blue `#315a8f`. Printed sheets keep their paper-form colors. There are Light and Dark themes plus an Auto/Light/Dark switch, so check both.
- **Demo Board** (menu, Christian and Admin only) swaps `DL` for an in-memory `DEMO_DL` and holds back live data (`LAST_REAL`) until Exit demo. Any new code that writes must go through `DL`, never a saved copy of the real database, or the demo could write to live Firebase.
- Keep suggestions short. The lead usually picks the recommended option and often skips long idea lists.

## Data (Firebase Realtime Database)

Path: `crews/<prefix+PIN>/orders/<id>`. Fixed keys live inside `orders` and have no `prod`, so the board ignores them:

- `_roster`: the crew list. `{names, colors, pins, leads, perms}` keyed `n0`, `n1`… in name order. `perms` holds what a lead granted a crew member (`add`, `rm`, `ho`, `sched`, `rep`, `paper`, `dc` Daily checklist, `dsp` Dispatcher view); check them with `perm(k)`, which is always true for leads, managers and Admin. `saveRoster` rebuilds the whole object, so any new roster field must be added there too.
- `_chat`: Crew Chat. Messages expire after 24 h.
- `_sched`: Schedule. `{hrs:{d,n}, w:{name:"DNO×7, Sun first"}, ov:{name:{on,u}}}`. Day shift starts at 6 AM and night shift at 6 PM. A night shift counts toward the day it started.
- `_handoff`: Shift Handoff, laid out as the Loader Shift Turnover sheet. `{d: draft, p: {id: post}}`. A draft with `v:2` is the turnover sheet (fields listed in the comment above `HO_ID` in index.html); posts without `v` use the old layout. Posting signs as outgoing (`sg.o`); the next lead signs as incoming (`sg.i`). Leads edit; posts are kept 7 days.
- `_recipes`: saved Custom blend recipes. `{id: {n: name, b: base product, f: base share of the total}}`. A custom blend order stores `prod` as `x:<base>:<share>` (e.g. `x:cs100:0.25`) plus `cname`, so every calculation scales from the key.

- `_mgmt`: Management logins. `{mID: {n: name, p: pin hash}}`. Managers sign in under Management, get full lead rights (`ME.mgr`, `ME.lead`), and are kept off the crew board, schedule and loader lists; starting a load doesn't make them the loader. Since v95 the same goes for anyone with Dispatcher view who isn't a lead (`isOffice()`): their name is never auto-filled as the loader.
- `_hist`: History. `{orderId: <the finished order> + clearedAt, clearedBy}`, written by Clear finished orders (instead of deleting) and kept 7 days; the first phone that can write removes older entries. The Shift Report reads it through `allDone()`. Remove on a load still deletes outright. Since v104 leads can also write a missed load straight into `_hist` from History's **Add a missed load** form (`haSave`); those entries carry `addedAt` / `addedBy` and show an ADDED LATER tag, and the day must be within the last 7 days. Since v105 the same form edits a History load (`haOpen(id)`, `HA_EDIT`): it patches only the fields it shows and adds `editedAt` / `editedBy`.
- `_presence`: who's online. `{deviceId: {n: name, v: page, t: ms}}`, written by `DL.presence` with a Firebase onDisconnect remove; the phone also removes it when the app goes to the background, and entries older than 3 minutes are ignored.
- `_daily`: Daily Checklist & Assignment (v86, under Lead, `perm("dc")`). `{eq:{eID:{n,t,os}}, pt:{<skey type>:"Tires|Lights|..."}, it:{iID:{n}}, s:{<shift start ms>:{c:{key:{n,t}}, sp:{spID:{n,by,t,dn}}, as:{<skey name>:{n,e,by,t}}, in:{eID:{n,t,ok,p:{i0:{n,ok}},nt}}}}}`. Equipment, inspection points per type (defaults in `DC_PTS`), the lead's own checklist items, and per shift: items checked, special tasks, one truck per loader, inspections. Writes use slash paths (`s/<start>/in/<eID>`) so phones don't overwrite each other; shifts are kept 7 days. Turnover checks itself from the incoming signature, Equipment Inspection when every assigned truck is inspected. Loaders inspect from the strip on the Load Log (`myEq`, `inspOpen`).
- `_rail`: Railcar timers (v88), on the Load Log under the summary tiles. `{c:{rID:{car, tk ("East"|"West"), by, at (start ms), min (minutes from start to done), done:{t,by,e}}}}`. A countdown that ends at `at + min`; `e` true means the car was marked empty, false means stopped, not empty. Finished cars are kept 7 days for the Shift Handoff's Fill from Load Log (South rail car status, Rail cars moved to empty line). Writes use slash paths (`c/<rID>/min`).
- `_yard`: Yard notes (v91), the lead's walk-around to-do list, collapsible at the top of the Load Log. `{n:{yID:{tx, by, t, dn:{n,t}}}}`. Leads (`canManage()`) add and remove; anyone can check one done. Only items added this shift show; older ones are removed after 7 days.
- `_fb`: App feedback survey (v99, bottom of the menu). `{r:{fID:{t, n (name or "" when sent without a name), e, h (1–5 ratings), u ("Load Log|Water timer|…"), bad, add}}}`. Anyone can send; leads (`canManage()`) see results and delete; kept 180 days.
- `_train`: Training tracker (v101, Lead menu, only the Admin login and Christian: `canTrain()` = `canDemo()`). `{t:{tID:{n, st, by, ld, rc, s:{skillKey:{l (1 shown, 2 with help, 3 alone), t, by}}, solo:{n,t}, nt}}}`. Skills are `TR_SK` (from the New Loader Training Program doc). Kept until removed; Print record reuses the report print view and fits one landscape page (`.trps`, sized by `rpOnePage`).
- `_trl`: Trailer system light weights (v103). `{u, by, src, l:{"707":{w (empty weight lb), g (gallons), c (compartments), ch (chems rule), s (status), nt}}}`, replaced whole when a lead pastes rows from the WTX Trailer Empty Weights sheet (Lead Panel). With no `_trl`, the built-in `TRL_SEED` (pulled 2026-11-28) is used. `trlOf(o)` matches the order's trailer number; Weight check shows the system LW, an estimate before scale-in, and a possible heel when scale-in is `TRL_HEEL` (500) lb or more over (Add heel figures gallons from the difference, `qcHeelFromDiff`).
- `_stats`: My Stats (v107, menu, `renderMs`). `{l:{<skey loader>:{<order id>:{t (end ms), m (load minutes, pauses out), g (ticket gal), p (prod), ot (1 on time, 0 late; missing with no leave-by)}}}}`, kept for good. `statSync` (every phone that can write, not in demo) adds or fixes a record for each done load on the board and in History, moves it if the loader changes, and drops it if the load was removed (under 6 days old and gone from both). Records are compared with `statSame` (Firebase returns keys sorted). `renameRoster` moves a loader's records. Each person sees their own; leads pick anyone. Office logins have none.

Pausing a load (v85) is saved on the order itself: `pauseAt` (start of the pause going now; null while loading), `pauseWhy`, `pauseBy`, `pausedMs` (total of finished pauses) and `pz` (`{pKEY:{a,b,w,by}}`, finished pauses; missing when empty). A paused load still has `status()` "loading"; check `isPz(o)`. Use `loadMs(o)` for load time (paused time left out) and `wEnd(o)` for when the water timer ends (it freezes while paused). Ending a paused load closes the pause through `pzClose`.

Waiting order (v90): a lead can set the order of waiting loads; each gets `qo` (1, 2, 3…). Sort waiting loads with `byQ` (loads with `qo` first, then by leave-by), not `byLbt`. Starting a load clears `qo`.

Shop TV board (v92): a read-only, full-screen board for the office desktop (`tvOpen`, `renderTV`, menu **Shop TV board**, or the app address with `#tv`). Its CSS classes start with `sb` because `tv*` names already belong to the Turnover sheet. It redraws when data changes (signature check) and updates timers in `tvTick` from `tick()`.

Dispatcher view (v94): `perm("dsp")` shows a switch at the top of the Load Log (`renderDsp`, remembered per phone in `tcw-dispatch`). When on, `#app.dspon` hides the board and shows one read-only table of every load on the board and in History, by shift, with LW, HW, gallons loaded (`dspNet`), acid and water, plus Copy for spreadsheet.

Changes to `_chat`, `_handoff`, `_presence`, `_hist` and `_stats` skip the board rebuild. `update` with `null` deletes a key.

Backup download (v106): Lead Panel → Backup (leads only). **Download backup** saves every fixed key and load from `LAST_REAL` as JSON (`bkData`), leaving out `_presence`, roster PIN hashes (kept as `true`) and `_mgmt` PIN hashes. **Loads spreadsheet** saves the board plus History as CSV, with the same columns as Dispatcher view's Copy for spreadsheet (`dspRow`). Nothing is written to Firebase; the last download time is kept per phone in `tcw-backup` and shows red after 6 days. There's no restore yet.

Load Out (v117, an idle game; replaced the v108–v116 point-and-click game): menu "Load Out (game)", only Christian and the Admin login (`canDemo()`; `showView` calls `lgHome` / `lgStop`). Top-down yard with roads (`IG_N`, `IG_E`, `igPath`); each truck (`IG.rigs`) runs ticket → hook (backs into a trailer slot) → scale in → water station (skipped for 36%) → acid station → scale out → gate, on a one-way loop since v120 (one-way edges in `IG_E` carry a third element 1) so trucks never turn around (since v121 the scale lane is x 200, every corner is rounded by `igSmooth` / `igSmoothPts`, roads are dirt drawn from the same rounded paths (`igRoadD`), backing into a trailer follows a curve (`igQuad`), the yard is 360×744 and edge to edge on phones, with a sticky cash bar and Upgrades / Crew / Stats tabs), paying `igPay` (gal/100 × product multiplier × premium, ×2 for a rush order). Your truck (rig 0) waits for a tap at each step and "Tap to work faster" until **Let a lead run your loads** is bought. Upgrades in `IG_UP`: pumps, quick hookup, scale, hire loaders (names from `ROSTER`, saved in the game), crew training, open acid/water stations (up to 3 each; since v127 they sit in three loading bays `IG_BY` on the station lane, 125 apart (a truck pulling in ignores anything past its own stop, so bays load at the same time) so a whole rig fits, water on the west side and acid on the east side of each bay, one truck per bay `IG.bay`; a truck does water then acid in the same bay, or pulls ahead to a bay further north), contracts (20%, 28%, 36% acid), premium customers. Orders (`igOrder`) use real board/History loads only as a reference for product mix and gallon sizes; trailer numbers from `TRL`. Rush orders pop up at Dispatch. Saved per phone in `tcw-idle-v1` (nothing to Firebase); offline earnings on return (`igOffline`, 75% of `igRate`, up to 8 hours), also when the phone wakes with the game open. Since v126 the game is full screen (`.igfs`, fixed, beside the pinned menu on wide screens): the whole yard always fits (`preserveAspectRatio` meet, no scrolling), slim top bar with a menu button, your truck card at the bottom, and Upgrades / Crew / Stats in a sheet that slides up (`#ig_sheet`); 900px and wider puts the card and the sheet in a right-hand column. The Stats card shows `IG_VER` (keep it equal to the `sw.js` version when the game changes). A truck with no step running picks it back up within 1.5 s (`r.stuck`). The top road and trailer lane have a lane each way (`igLaneOff` shifts points `IG_W` to the right); oncoming trucks never block each other. Trailers pivot on their rear axle `IG_AX` behind the kingpin (`igFollow`), so they straighten soon after a turn. The yard is 360×880 since v122 (scale lane x 200 with the stop at y 468 so the whole rig sits on the deck, station lane x 290, corner radius `IG_R` 45, 7 trailer slots). One truck at a time goes through the two top corners (`IG_Z`, `igZoneWait`). At the trailer lot (also in `igZoneWait`), a truck pulls out of its slot only when the lane beside it and the neighbouring slots are clear, then commits (`r.exitGo`); trucks coming down the lane yield to a truck pulling out ahead. A truck parked in a slot (not pulling out yet) never blocks lane traffic, and it sits square once hooked. Trucks queue behind each other (`igBlocked`: same-direction trucks and trailers ahead within 16 units stop it; a truck held 90 s eases through as a last resort).

Load card quick boxes (v114): the ✎ row at the top of an open card is two even rows of three: Gallons, Leave by, Ticket, BOL, **Heel**, **Note** (`qcOpen(id,q)` with `q` = gal/lbt/ticket/bol/heel/notes; notes use the `qcm_ta` textarea and **Clear note**). The Special instructions box is also a button that opens the note. Card spacing is tightened under "Tighter load card (v114)". The Help picture in "Starting a load" copies this row.

Menu items marked `hidden` (v131): `#drawer button` sets `display:block`, so `#drawer button[hidden]{display:none}` is what keeps locked items (Training, Demo Board, Load Out, History, Shift Report, Daily Checklist) out of crew menus. If the app gets no data within 10 s, a red banner (`#nodata`) explains the network may be blocking it (work computers and work Wi-Fi); it hides as soon as data arrives.

Crew PIN (v132): the menu has **Change crew PIN** for everyone (`nav_pin`: clears `tcw-loadlog-pin` and `tcw-user`, reloads to the Crew PIN screen). On the Crew PIN screen a PIN with no log says so and can be retyped; starting a new crew log needs the backup lead PIN or the Admin PIN (`s_newbox`, checked against `LEAD_HASH` / `ADMIN_HASH`), so a typo can't create an empty log.
