# Which kinds of trees grow in the park

**Counted from the city's tree register, which has gaps.** The figures describe the 13,689 registered trees, not every tree in the park.

## Method

| Step | What happens | Why |
|---|---|---|
| Names | Garden forms join their species; "Platanus acerifolia" and "Platanus x hispanica" count as one | The register has 130 names for 89 species and hybrids |
| No species | 76 trees keep only their genus, mostly elms bred from several species | No species is guessed |
| Where they stand | Share within 20 m of mapped water and share inside mapped woodland (OpenStreetMap) | Shows which kinds keep to the ponds |
| Hectares | Most frequent genus in hexagons of one hectare, only with 10 or more trees | Shows the pattern without 13,689 dots |

Trees: Baumbestand Berlin, revised 2026-04-09. English names were added by hand (`web/src/i18n/names.ts`).
Rebuild with `tiergarten kinds`. Settings are in `pipeline/config.yaml`.

## Results

- 89 species and hybrids from 50 genera. Oak (26 %), maple (24 %) and beech (18 %) make up 68 % of the trees.
- 12 species account for 90 % of the trees. 45 species have five registered trees or fewer.
- 94 % of the alders stand within 20 m of mapped water, against 16 % of all trees.
- 341 registered trees were planted since 2000. 31 % of them are limes, 14 % oaks and 12 % maples.

## How far to trust it

- The register is empty in parts of the park (see `data-inventory.md`). A kind that is missing here may still grow there.
- Names were not checked on site.
- Water includes the Spree and the canal along the edge of the park.

## Colours

The six most frequent genera have a colour of their own. The colours were chosen so that every pair differs, also with
red-green colour blindness. Fine differences among thousands of dots stay hard to see, so one kind can be picked and the others fade.
