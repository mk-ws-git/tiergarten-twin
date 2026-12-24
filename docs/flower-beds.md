# Flower beds

79 beds and bushes in ten gardens, drawn with the plants that are documented there. Every value is in
`pipeline/flowerbeds.yaml`; `pipeline/tiergarten/flowerbeds.py` turns it into `web/public/data/flower_beds.json`.
Rebuild alone with `tiergarten flowerbeds`. No published planting plan was found.

## Where the beds are

| Outline | Beds | How exact |
|---|---|---|
| OpenStreetMap (Overture 2026-12-16) | 20: rock garden, Floraplatz, most of the Rosengarten | As mapped by volunteers |
| Traced by hand from the city's aerial photo, summer 2025, 0.2 m | 38: beds by the teahouse, Steppengarten, Luiseninsel, rose beds by the canal, fountain circle of the Rosengarten | About half a metre |
| Habitat map Berlin 2024 | 4 areas of planted perennials under trees | Mapped 2003 to 2013, checked on photos of 2023 |
| Sightings (Pl@ntNet through GBIF) | 17 yellow azaleas, one bush for each place | 3 to 12 m, as stated in the record |

## What grows in them

A plant with a `source` is documented for that garden. A plant without one is **illustrative**, and the panel lists it apart.

| Garden | Documented by | Illustrative |
|---|---|---|
| Englischer Garten, rock garden | Monument office, sightings | Columbine, the mix |
| Englischer Garten, by the teahouse | Audio walk of about 2023 (its page has no date), Tagesspiegel 1 March 2015 for the bulbs | Which stretch has which flower, height of the yews |
| Rosengarten | Audio walk: 'Gloria Dei', 'Schneewittchen', 'Little White Pet', 'Gertrude Jekyll', shrub roses and companions | Roses in the side circles and the inner ring |
| Floraplatz | District press release, 15 March 2023, and the monument office on its completion | Which plant stands where |
| Steppengarten | The volunteers' own plant list and diary | The mix |
| Luiseninsel | Tagesspiegel 2015, audio walk, aerial photo for shapes and colours | Kinds of the purple, lilac, yellow and silver plants. The pattern changes every year |
| Rose beds by the Landwehrkanal | Habitat map: roses | Kinds and colours, lavender |
| Rhododendronhain | Sightings | It has many more bushes in violet, pink and white; nobody has mapped them |
| Perennials under the trees | Habitat map for the area; sightings south of the Rosengarten | Hostas, ferns and others elsewhere |

The place of every single plant is illustrative. Flowering times are typical for each plant, not observed here.

## How they are drawn

- `web/src/scene/flowers.ts` decides what stands where and how it looks on a day: bulbs vanish in summer, bedding is planted in
  May and cleared in autumn, roses keep bare stems, grasses and dry stems stand until they are cut in late February.
- `web/src/scene/flowerModels.ts` draws 16 plant shapes into one picture and sets up to 26,000 plants (10,000 on a phone) in one
  go around the viewer. Farther beds are painted on the ground in the average colours of the same plants.

## Left out

- Fuchsiengarten and two smaller beds: outside the park's outline
- Lawns of the Soviet War Memorial, and the gravel circle in the middle of the Rosengarten
- A perennial area of 985 m² on the Luiseninsel (habitat map 2401F029753), because its plants and its state are unclear
