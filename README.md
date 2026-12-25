# Hivehold

An upright, one-thumb tower defence game for iPhone and iPad. Plant defenders beside the path,
upgrade them and the hive with honey, and hold on as every level gets harder. When the hive falls,
royal jelly from the run buys permanent upgrades, so the next run gets further.

There are five maps. Clearing level 10 on one opens the next.

## Put it on your iPhone

You need a Mac with Xcode 27 or newer and [Node](https://nodejs.org) 24 or newer. Your iPhone needs iOS 16 or newer.

1. In this folder, run `npm install`, then `npm run ios:sync`, then `npm run ios:open`.
2. In Xcode, click **App** in the left column, open **Signing & Capabilities**, and choose your Apple ID under Team.
3. Plug in your iPhone, pick it at the top of the window, and press the play button.

A free Apple ID is enough to test on your own phone. Selling on the App Store or using TestFlight
needs the paid Apple Developer Program.

**Before your first upload**, change `com.example.hivehold` to your own id in both
`capacitor.config.ts` and Xcode's Signing & Capabilities. It can't be changed once the app exists.
Also check that nobody else is using the name Hivehold on the App Store.

After changing any game code, run `npm run ios:sync` again.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Play in a browser, with changes showing as you save |
| `npm test` | Check the rules, saves and purchases |
| `npm run balance` | Have two bots play 24 runs each and report how far they get on each map |
| `npm run build:preview` | Make a single web page you can share, in `dist-preview` |

## Where things are

- `src/core/config.ts`: every number that sets difficulty, prices and rewards. Start here to tune the game.
- `src/core/sim.ts`: the rules. No graphics, so bots and tests can run it.
- `src/core/map.ts`: the maps. Paths, burrows, planting spots, strength and rewards.
- `src/render/`: all the art, drawn in code. `ground.ts` has each map's colours and scenery.
- `src/ui/`: buttons, panels and menus.
- `src/platform/store.ts`: purchases and ads. See `docs/MONETIZATION.md`.

## How the difficulty works

The strength of each level grows by about 29% or more, while the honey you earn grows by 10%.
Upgrades can keep up for a while but never forever, so every run ends. Tests check this
for the first 100 levels. Change `THREAT` and `HONEY` in `config.ts` to make runs longer or shorter,
then run `npm run balance`.

## The maps

| Map | What's new | Strength by level 10 | Royal jelly |
| --- | --- | --- | --- |
| Meadow | One long winding path | ×1 | ×1 |
| Creek | Two ways in that join halfway. The second opens at level 3 | ×2 | ×1.5 |
| Pumpkin patch | The path splits around the middle | ×3 | ×2 |
| Rockery | Burrows, where nothing can hit the bugs | ×4 | ×3 |
| Moonlit garden | Hive in the middle, bugs from both ends, shortcuts from level 6 | ×6.5 | ×4 |

With these numbers the casual bot opens them on about runs 2, 4, 7 and 12.

To add a map, copy an entry in `MAPS`, change the coordinates, and give it colours in `THEMES` in
`src/render/ground.ts`. The field is 360 wide and 500 tall. `npm test` tells you if a planting spot
is on a path, too far from one, or too close to another. Add new maps at the end, and don't reorder
the planting spots of a map people have played, because saved games refer to them by position.
