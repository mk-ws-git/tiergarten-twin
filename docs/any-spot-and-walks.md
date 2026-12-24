# Any spot or area, and the way there

## Any spot or area

Tap any ground in the park, or draw an area ("Search", then "draw an area"), and the panel of the ponds and gardens opens
for it: sightings, trees, history, direct sun, summer heat and rainwater. A spot counts 25, 50 or 100 m around it.
A tapped tree, path or bench keeps its own record, with a link to everything around it.

Nobody knows beforehand where someone will tap, so the browser does the sums (`web/src/places/area.ts`):

| Part | How |
|---|---|
| Trees | Registered trees inside the shape. The panel says "Incomplete" from 10% woodland without a registered tree |
| Sun and heat | Mean of the 10 m cells the shape touches, from the grid behind the shade and heat maps |
| Rainwater | Share of the ground in a hollow of the rain model, and the deepest hollow. See `rain.md` |
| Sightings | Confirmed ones inside the shape, all years |
| History | The same ground cut out of each plan and photo. A plan that is blank there is named, not shown |

A test compares the browser's figures with those of the pipeline for all 14 ponds and gardens: trees within 1.5%,
the grid values within 0.4 of a degree or an hour.

Limits: those in `places.md` hold here too. Any spot has no description of its history, because nobody has looked at it
there. The sun model has no values on water, so a pond shows the sun on its banks. The satellite sees about 100 m at once,
so the measured heat of a small spot is that of its neighbourhood.

## The way there

From 9 stations and 54 bus stops within 700 m of the park, the panel finds three walks to a pond, a garden, a spot or a
drawn area. `pipeline/tiergarten/walks.py` prepares the ways (`web/public/data/walks.json`, rebuild alone with
`tiergarten walks`); `web/src/walk/walks.ts` finds the walks.

| Walk | What counts |
|---|---|
| Shortest | Metres only |
| Gentle | A metre of loose ground counts as 1.6, of a steep way as 5, of steps as 20, of an unknown way as 1.3 |
| Shaded | A metre in the sun counts as three in the shade, a metre of unknown shade as two |

These weights are our choice, not measured. From the 9 stations to the 14 ponds and gardens, the gentle walk differs from
the shortest in 94 of 126 cases, typically by 40 m, and is then typically 22 points more paved and gentle. The shaded walk
differs in 96 cases, typically by 85 m, but gains only about 4 points of shade, because most ways in the park are shaded anyway.

Limits
- A walk begins at the mapped middle of a station or at the bus stop, not at an exit, and ends at the edge of the place
- Shade is modelled for a clear 21 June, 11:00 to 17:00, and only inside the park
- The terrain model ends just outside the park. Beyond it no slope is known, and the panel gives that share
- Waiting at lights, kerbs, width and damage are not in the data. It is a guide, not a statement that a way is accessible
