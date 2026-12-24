# The park through time

"History" in the menu opens a page that lays an old plan or photo over the 2025 aerial photo.
Settings, control points and credits are in `pipeline/history.yaml`.

## What is shown

| Period | Material | Licence | Typical error | Worst | Checked at |
|---|---|---|---|---|---|
| 1765 | Engraved plan, unknown author, Moll map collection, Moravian Library Brno ([Commons](https://commons.wikimedia.org/wiki/File:Geometrischer_plan_des_Koeniglichen_Thiergartens_vor_Berlin_1765.jpg)) | Public domain | 8 m | 19 m | 10 places |
| 1835–37 | Lenné's design, sheets [05](https://commons.wikimedia.org/wiki/File:Tiergarten-Plan_von_Lenn%C3%A9,_1835_-05.jpg) (1835), [06](https://commons.wikimedia.org/wiki/File:Tiergarten-Plan_von_Lenn%C3%A9,_1835_-06.jpg) (1836) and [07](https://commons.wikimedia.org/wiki/File:Tiergarten-Plan_von_Lenn%C3%A9,_1837_-07.jpg) (1837), drawn by Gerhard Koeber (1809–1852), Landesarchiv Berlin | Public domain | 13 m | 36 m | 25 places |
| 1910 | Straube's Übersichtsplan, 44 sheets. The city's record gives 1910 and 1922 as its dates | Datenlizenz Deutschland Zero 2.0 | 2 m | 5 m | 6 places |
| c. 1928 | Aerial photos, Hansa Luftbild, dated by the city only as "um 1928" | Datenlizenz Deutschland Zero 2.0 | 4 m | 5 m | 5 places |
| June 1953 | Aerial photos, 1:22,000 | Datenlizenz Deutschland Zero 2.0 | 6 m | 10 m | 6 places |
| Summer 2025 | TrueDOP, the reference | Datenlizenz Deutschland Zero 2.0 | – | – | – |

The licences were read on the Commons file pages and in the city's metadata records on
23 December 2026. "Public domain" is what Commons states for the scans.

## How the plans were placed

The city's maps already have coordinates. The scans of 1765 and 1835–37 do not. For each sheet,
7 to 10 places that still exist or appear on the 1910 map (avenue crossings, gates, squares)
were marked on both. A least-squares fit then finds the shift, turn and stretch that match them
best. It does not bend the plan, because bending made the error at unused points larger.

**Error of the plans:** each place was left out once and predicted from the others. "Typical" is
the median of those misses. It is relative to the 1910 map, which is itself about 2 m off.
**Error of the city's maps:** distances to the 2025 photo, read by eye at clear points.

So an avenue on Lenné's plan can be compared with today's avenue, but not the edge of a pond to the metre.

## What to keep in mind

- Lenné's sheets are designs. They show what was intended, not always what was built.
- The three sheets cover the park from the Großer Stern eastwards. The west is left empty.
- The tree losses after the war (about 700 of 200,000 left, replanting from 17 March 1949) come from
  [Wikipedia](https://de.wikipedia.org/wiki/Gro%C3%9Fer_Tiergarten), not from the photo.

## Found, but not used

| Material | Why not |
|---|---|
| "Der Thiergarten bei Berlin im Jahre 1840", lithograph by Koeber | The scan is on a map dealer's site and its image rights are not cleared. It would show the park just after Lenné's work |
| Situations-Plan by Horstmann, 1833 | Public domain, but the scan is too small and it is about 25 m off, up to 60 m |
| Aerial photos 1938 | The city's service is empty over the park |
| Aerial photos 1954 to 1999 | Mostly published as single, unplaced photos, not as a map |
| Hobrecht plan 1862 | A modern redrawing on top of a modern map |
| Plans of 1698, 1656, 1743, 1792 and 1793; Lenné's sheets 01 to 04 | Public domain, not placed yet |
