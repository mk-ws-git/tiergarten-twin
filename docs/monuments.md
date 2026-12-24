# Monuments shaped by hand

Checked on 23 December 2026.

The city's 3D model shows the Brandenburg Gate as a closed block and the column of the Siegessäule not at all.
Twelve monuments and landmarks are therefore shaped in code (`web/src/scene/monuments.ts`, `web/src/scene/bellevue.ts`, `web/src/scene/reichstag.ts`). They are illustrations on measured outlines,
not surveys. Do not measure from them.

**How to read the table**

- **City model**: position and outline from Berlin's LoD2 model (revised 26 March 2026) or the 2025 aerial photo.
- **Published**: a size given by the linked source.
- **From photos**: read from photographs by eye, so it can be off by some tens of centimetres, more at the top of the Siegessäule.

| Monument | City model | Published | From photos |
|---|---|---|---|
| Brandenburg Gate | Outline of gate, halls and gatehouses; roof heights | Columns 13.5 m high and 1.73 m wide; passages 5.65 m and 3.80 m; about 26 m with the Quadriga; 20.3 m without ([source](https://de.wikipedia.org/wiki/Brandenburger_Tor)) | Beam, frieze, upper storey, Quadriga, number and place of hall columns |
| Siegessäule | Outline of base and round hall, up to 18 m | 67 m; platform at 50.66 m; figure 8.32 m; four drums; 60 gilded gun barrels on the lower three ([source](https://de.wikipedia.org/wiki/Siegess%C3%A4ule_(Berlin))); the figure faces west ([source](https://austria-forum.org/af/AustriaWiki/Berliner_Siegess%C3%A4ule)) | Drum heights, foot of the figure, number of hall columns, capital, reliefs, mosaic |
| Soviet War Memorial | Curve and height of the colonnade; guns, sarcophagi and tanks from the aerial photo | 20 m with the soldier ([source](https://www.berlin.de/landesdenkmalamt/denkmale/denkmale-der-alliierten/udssr/mitte/sowjetisches-ehrenmal-im-tiergarten-648088.php)); two T-34 tanks and two ML-20 guns | Four pillars on each side, the split into 12 m block and 8 m figure, height of the plinths |
| Bismarck | Outline and height of the platform | 15 m high, 20 m wide, 12 m deep; figure 6.6 m ([source](https://de.wikipedia.org/wiki/Bismarck-Nationaldenkmal_(Berlin))) | Pedestal and side figures |
| Moltke | Position | Pedestal 6 m, figure 5 m ([source](https://de.wikipedia.org/wiki/Moltke-Denkmal_(Berlin))) | Everything else |
| Roon | Position | Pedestal 6 m ([source](https://de.wikipedia.org/wiki/Roon-Denkmal_(Berlin))) | Figure, about 4.75 m |
| Beethoven, Haydn, Mozart | Position from the aerial photo | 10 m ([source](https://de.wikipedia.org/wiki/Beethoven-Haydn-Mozart-Denkmal)) | Everything else, and which side faces south |
| Goethe | Position from the aerial photo | 6 m; figure 2.72 m ([source](https://de.wikipedia.org/wiki/Goethe-Denkmal_(Berlin))) | Everything else, and its direction |
| Lessing | Position from the aerial photo | Pedestal 4 m, figure 3 m ([source](https://de.wikipedia.org/wiki/Lessing-Denkmal_(Berlin))) | Everything else, and its direction |
| Richard Wagner | Outline and height of the shelter | Figure 2.7 m ([source](https://de.wikipedia.org/wiki/Richard-Wagner-Denkmal_(Berlin))) | Everything else |
| Schloss Bellevue | Outline, eaves and ridges of all wings; lawn, clipped yews, steps and flagpoles from the aerial photo | 19 window axes, a middle bay of three axes with four Corinthian pilasters, clock, three statues and gilded lettering, archways in the side bays, wings of three storeys ([source](https://de.wikipedia.org/wiki/Schloss_Bellevue)) | Window sizes and frames, ornaments, height of the flagpoles, garden front |
| Reichstag | Outline from the 3D model; heights of roofs, towers, gable and the curve of the dome from the 1 m surface model of 2025 ([DOM1](https://gdi.berlin.de/data/dom/atom/)) | | Window axes, storeys, columns, pinnacles, statues, flagpoles, ribs of the dome (illustration), sides and back (repeat the front) |

The figures follow the pose of the real ones, but faces, clothes and reliefs are simplified. Inscriptions are bars
of gold. Floodlights at night are decoration: only the gate, the Siegessäule, the Soviet memorial, Schloss Bellevue and the Reichstag have them here,
and their real switching times are not known to the map.

Not shaped yet, because no published size was found: Friedrich Wilhelm III, Queen Luise and the smaller sculptures.

## Rights

Photos from Wikimedia Commons were only looked at for these shapes, and the shapes are our own code.
The LoD2 model and the aerial photo are under Datenlizenz Deutschland Zero 2.0.

## How it works

- `sculpt.ts` has the tools: blocks, turned and lofted shapes, grooved columns. `figures.ts` has people, horses and wings.
- Each monument becomes one mesh with a colour per corner, about 290,000 triangles in all. The shapes are made in the
  browser, so nothing more is downloaded.
- `replaces` lists the records of the city model that a monument stands in for. If the city changes these record numbers,
  a test fails.
- `obstacles` tells the walk mode where columns and walls are, so visitors can walk through the gate.
