# Old photos from the ground, over the 3D view of today

Checked on 24 December 2026.

Thirteen photographs from about 1860 to 1989 lie over the 3D map, seen from the same spot, in the same direction and
through the same lens. A slider uncovers the park of today. In the app: History, then "From the ground".
Eight of the photos also lead to a photo of our time that shows about the same.

## How a photo finds its place

1. The photo shows things whose position and height are known, such as the columns of the Brandenburg Gate or the
   corners of the Reichstag. Where each of them appears was read from the picture by eye, to about 0.3 % of its width.
2. Only one camera puts all of them there at once. Least squares finds its position, height, direction and lens
   (`pipeline/tiergarten/photos.py`). The readings are in `pipeline/photos.yaml`.
3. The map gives its own 3D camera the same values (`aimLikePhoto` in `web/src/history/photos.ts`). Old cameras often looked
   straight ahead and shifted the lens to get a tall building in. The map copies that too, so upright lines stay upright.

**Worked out** (8 photos) means that the known points alone fix the camera. **Estimated** (5 photos) means that something
had to be assumed, usually the lens. The page says for each photo which of the two it is, what it rests on, and
how far off the spot may be.

| Photo | Basis | Typical misfit, % of the width | Spot within |
|---|---|---|---|
| 1860, gate | Worked out | 0.30 | 80 m, mostly along the line of sight |
| 1879, Kemperplatz | Estimated | | 25 m |
| 1880, Königsplatz | Worked out | 0.17 | 6 m |
| 1901, Reichstag | Worked out | 0.15 | 20 m |
| 1904, Richard Wagner | Estimated | | 20 m |
| 1933, Siegesallee | Estimated | | 90 m |
| 1936, from the gate | Estimated | | 10 m |
| 1938, from the gate | Estimated | | 10 m |
| 1945, gate | Worked out | 0.43 | 6 m |
| 1946, Reichstag | Worked out | 0.23 | 15 m |
| 1947, vegetable plots | Worked out | 0.20 | 80 m |
| 1982, Reichstag | Worked out | 0.19 | 90 m |
| 1989, Wall at the gate | Worked out | 0.22 | 15 m |

**A check that did not go into the method:** the photo of 1901 was taken from the platform of the Victory Column, which
stood on Königsplatz until 1938. Solved from the Reichstag alone, the camera lands 3.5 m from the column's place on
the 1910 map.

## What to keep in mind

- The 3D side is the map, not a photo. It is drawn in clear daylight and in the photo's season; the real light is unknown.
- Trees and shrubs closer than 8 m to the camera are left out, because the spot is not known well enough to say
  whether they would stand in the way.
- "Spot within" follows from how well the points fit (twice the standard error in the worst direction).
  It cannot show a mistake in reading a corner.
- Titles and dates come from the archives' own descriptions. Some old ones are only approximate.

## Rights

Every photo is in the public domain or under CC0, CC BY or CC BY-SA. Author, licence and source page are stored with each photo
and shown beside it. Photos were made smaller, and white rims and caption strips were cut off. A changed CC BY-SA photo stays
under the same licence. The licences are those stated on Wikimedia Commons; nobody asked the archives again.

## What was left out

55 photos were looked at. Most show no known building, so nobody can say where they were taken. That includes the woodland photos
of H. W. Vogel (1866). Others were dropped because the readings contradicted each other, or because
the Victory Column looks the same from four sides. Most dated photos show the edges of the park. Photos of the ponds, islands and bridges
inside it exist in archives, but none with a clear licence and a known spot was found.

## Made for these views

- **The Reichstag** is shaped by hand now (`web/src/scene/reichstag.ts`), because four of the photos show it. See `monuments.md`.
- **Lawns outside the park**, such as the Platz der Republik, are drawn while walking. They come from OpenStreetMap (`context_green.json`).

Rebuild with `tiergarten photos`.
