# The Stadtbahn

The city's 3D building model holds the railway viaduct as closed boxes. Each stretch is in it twice, once as "Stadtbahnviadukt" and
once as the rooms below it, with walls in the same place, so they flickered. Some boxes have a placeholder height of 3 m, and
the bridges are missing. `web/src/scene/railway.ts` draws the railway instead, and 55 blocks of the city model are left out.

## What it rests on

| Part | Status | From |
|---|---|---|
| Lines of the tracks, outlines of platforms | Recorded | OpenStreetMap through Overture Maps |
| Height of the rails | Measured | Surface model DOM1 of Berlin, 1 m cells, 2025. Low values along the four tracks, so that trains, masts and roofs do not count |
| Edges of the viaduct | Measured | The same surface model: how far the deck stays level beside the outer tracks |
| Where it crosses streets and water | Recorded | Bridge outlines in OpenStreetMap. Four small street openings were added from the street lines |
| Place, eaves and ridge of the halls | Measured roughly | Read off the surface model at a few cross-sections |
| Brick arches, concrete deck edge, plate girders, wide glass hall at Hauptbahnhof | Usual form | Photos and the article on the [Berliner Stadtbahn](https://de.wikipedia.org/wiki/Berliner_Stadtbahn) |
| Width of each arch, what stands in it, signs over shops, columns, masts, canopies | **Illustration** | Real arches are about 8 to 15 m wide. Shops are placed near streets and stations by chance |

## Heights

The map's ground is flat. So the height drawn is the rail above sea level minus the level of the streets beside it, smoothed over
several hundred metres: about 6 m near Bellevue and 10 m at Hauptbahnhof. All four tracks have one height at each place. Under the
wide halls of Zoo, Hauptbahnhof and Friedrichstraße the rails cannot be seen from the air, so the height runs on evenly from end to end.

## Files

- `tiergarten railway` rebuilds both files from the downloads. It needs `buildings_3d.json` from an earlier build.
- `web/public/data/railway.json`: axis with rail height and edges every 5 m, openings, platforms, halls, further tracks, replaced blocks
- `web/public/data/rail_tracks.json`: one line per track from west to east, `[longitude, latitude, rail height above the flat ground]`.
  Trains run on it. 4.4 m above the rails and 1.5 m to each side are kept free, and a test checks that.

## Limits

- 32 street lamps recorded below the railway are not drawn, because it is not recorded how they are fixed there.
- The two office blocks and the north-south hall across Hauptbahnhof are not drawn. It lies outside the area with buildings.
- The entrance building of Tiergarten station is left out, because the city model joins it to the viaduct.
- The bridges over the Spree and Humboldthafen have a plain form, not their own.
