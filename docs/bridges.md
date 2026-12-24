# Bridges

The city's 3D building model has each bridge only as a solid box from the lowest point up to the deck, which looks like a
block to someone on foot. `web/src/scene/bridges.ts` draws 53 bridges with open spans, decks that rise and fall, and railings. They are
illustrations on recorded places and sizes, not surveys.

Railway bridges belong to the viaduct in `railway.md`.

## Drawn after their real design

Photos were looked at and not copied. Railings, ornaments, lamps and figures are simplified.

| Bridge | Size used | What it rests on |
|---|---|---|
| Löwenbrücke | 17.3 × 2 m, deck 1 m | Length and width as published, deck height from the city's 3D model, drawn from photos of the bridge rebuilt in 2025 ([source](https://de.wikipedia.org/wiki/L%C3%B6wenbr%C3%BCcke_(Berlin))) |
| Adlerbrücke | 11.55 × 3.25 m, deck 1.1 m | Length and width as published, deck height from the city's 3D model, drawn from photos ([source](https://de.wikipedia.org/wiki/Liste_der_Br%C3%BCcken_in_Berlin/A)) |
| Stufenbrücke | 10.7 × 3.36 m, deck 1.35 m | Length and width as published, drawn from photos. The deck height is estimated from them ([source](https://de.wikipedia.org/wiki/Liste_der_Br%C3%BCcken_in_Berlin/S)) |
| Reiterbrücke | 13 × 5.62 m, deck 1.7 m | Length and width as published, deck height from the city's 3D model, drawn from photos ([source](https://de.wikipedia.org/wiki/Liste_der_Br%C3%BCcken_in_Berlin/R)) |
| Gotische Brücke | 6.4 × 4.1 m, deck 1.5 m | Deck height from the city's 3D model. It is known to be cast iron, but the pointed pattern is a guess from its name ([source](https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09046318)) |
| Rosa-Luxemburg-Steg | 46 × 3 m, deck 3.3 m | Length and width from the city's 3D model, drawn from photos. The deck height is estimated, because the banks below are paths ([source](https://de.wikipedia.org/wiki/Lichtensteinbr%C3%BCcke)) |
| Lichtensteinbrücke | 46 × 5.2 m, deck 3.3 m | Length and width from the city's 3D model, drawn from photos. The deck height is estimated, because the banks below are paths ([source](https://de.wikipedia.org/wiki/Lichtensteinbr%C3%BCcke)) |
| Gerickesteg | 54 × 5 m, deck 3.4 m | Span and width as published, drawn from photos. The deck height is estimated ([source](https://de.wikipedia.org/wiki/Gerickesteg)) |
| Lutherbrücke | 60 × 25.9 m, deck 2.3 m | Length, width and arches as published, deck height from the city's 3D model, drawn from photos ([source](https://de.wikipedia.org/wiki/Lutherbr%C3%BCcke)) |
| Moltkebrücke | 78 × 26.7 m, deck 2.2 m | Length and width as published, deck height from the city's 3D model, drawn from photos ([source](https://de.wikipedia.org/wiki/Moltkebr%C3%BCcke)) |
| Lessingbrücke | 78 × 27 m, deck 2.1 m | Deck height and width from the city's 3D model, drawn from photos ([source](https://de.wikipedia.org/wiki/Liste_der_Br%C3%BCcken_in_Berlin/L)) |
| Hiroshimasteg | 29 × 2.6 m, deck 3 m | Length and width from the aerial photo, drawn from photos. The deck height is estimated ([source](https://de.wikipedia.org/wiki/Liste_der_Br%C3%BCcken_in_Berlin/H)) |
| Path bridge | 9 × 5 m, deck 1.2 m | Deck height from the city's 3D model, drawn from photos ([source](https://commons.wikimedia.org/wiki/File:Footway_in_Berlin_on_2026-05-24.jpg)) |
| Holzbrücke Bremer Weg West | 12.2 × 4.36 m, deck 1.4 m | Span and width as published, deck height from the city's 3D model, drawn from photos ([source](https://www.berlin.de/sen/uvk/mobilitaet-und-verkehr/infrastruktur/brueckenbau/holzbruecke-bremer-weg-west/)) |

- **Gotische Brücke:** the pointed pattern in its railing is a guess from the name. No photo of its present state could be opened.
- **Lessingbrücke, Lutherbrücke, Moltkebrücke:** pier heads, posts and lamps stand where the design has them, but their number and
  sizes are estimated. The griffins of the Moltkebrücke are winged lions without beaks.

## Usual forms

For all other bridges the place is recorded, and the deck height too where the city model has the bridge. Length and width come from
the aerial photo (TrueDOP 2024) or OpenStreetMap. No source for their looks was found, so they got a brick arch, a concrete beam
or a timber deck with a plain railing. The info panel says so for each one.

Twelve path bridges that OpenStreetMap records stand where our water data shows no water, probably over pipes. They are low
crowns with two railings, and their height is not recorded. A thirteenth, near the northern edge, is left out because
the tree register has two trees on it. The railway viaducts keep the blocks of the city model.

## What the flat ground changes

The scene's ground, paths and water are all at one height, while real banks lie above the water. Ramps therefore lead up to
every deck, and most are steeper than the real ones. The high foot bridges are drawn at an estimated height.

## On foot

- Visitors walk over the decks at their height, and railings stop them.
- Paths along the bank pass below the Rosa-Luxemburg-Steg and the Lichtensteinbrücke.
- Paths and roads are not drawn on the water below open spans.
- Bridges beyond the edge of the walking area can be seen but not reached.
