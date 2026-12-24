# Plants and animals seen in the park

**Question:** which plants and animals have people reported inside the park, and where?

| Part | Status |
|---|---|
| Species, date, position | **Observed** by visitors, species confirmed by others on iNaturalist |
| Accuracy of the position | **Stated** by the phone or the observer. 1,241 of the 6,362 records state none |
| How common a species is | **Not known** from this data |

## Results, 24 December 2026

| Group | Sightings | Kinds |
|---|---|---|
| Plants | 2,226 | 267 |
| Birds | 2,091 | 58 |
| Insects | 991 | 322 |
| Other animals | 756 | 82 |
| Fungi and lichens (off at first) | 298 | 102 |

Species alone, counted from the names: 265 plants, 55 birds, 304 insects, 76 other animals, 95 fungi and lichens.

### Over the years

Bird sightings rose from 62 in 2018 to 475 in 2026 (up to 7 December), and the people who reported them from 8 to 81. The number of
species per year has stayed between 36 and 39 since 2022. **So the rise mostly shows more people using iNaturalist, and says nothing about whether there
are more birds.** The earliest confirmed sighting is a Common Blackbird of 1 April 2006.

677 people reported them. "Kinds" are mostly species; a few records name only a genus or a wider group.

## Source

[iNaturalist Research-grade Observations](https://doi.org/10.15468/ab3s5x), read through the open interface of
[GBIF](https://www.gbif.org/), the international register of species records. GBIF's copy was last updated on 17 December 2026.
It holds only part of iNaturalist:

- the species is agreed on by at least two people, and there is a photo or sound
- the plant or animal is wild, so planted trees and flower beds should be missing
- the observer chose an open licence that allows changes: CC0, CC BY, CC BY-SA, CC BY-NC or CC BY-NC-SA

### Unconfirmed sightings

GBIF does not have the sightings that still need a second opinion, so these come from
[iNaturalist's own interface](https://api.inaturalist.org/v1/docs/), read on 24 December 2026. 2,851 pass the same rules for outline,
accuracy, blurring and licence, and name at least a family. They are off at first, drawn as rings, and marked in the panel.
All figures above are about the confirmed ones only.

Sightings with all rights reserved are not on the map, and neither are those that iNaturalist calls "casual", mostly planted or kept ones.

## How it works

`pipeline/tiergarten/sightings.py`, run alone with `tiergarten sightings`. Add `--force` to download again.

1. All records in the rectangle around the park are read (9,292). Their number is compared with the total that GBIF states.
2. Only points inside the park outline stay.
3. 37 of these are left out because iNaturalist blurs their position by up to about 26 km, to protect the species or because the
   observer asked for it. The dot would be in a random place.
4. 1,111 are left out because their stated accuracy is worse than 100 m (`accuracy_m` in `config.yaml`). 5 more belong to other
   groups of life, such as slime moulds. 27 unconfirmed ones are left out because their licence forbids changes.
5. Scientific names follow the Catalogue of Life where GBIF gives them. English and German names are the ones that most checklists
   in GBIF use.

The species pages and the time filter count in the browser, from the same file (`web/src/sightings/speciesHistory.ts`), and use confirmed
sightings only. A name counts as a species if it has at least two parts; "Corvus" alone does not, and a domestic form counts with its species.

The browser loads one file (about 150 KB compressed) when the layer is switched on. A photo comes from iNaturalist's open
photo store only when someone opens a sighting.

### Photo pins

Each species has one photo for its pins: the one that iNaturalist's members chose to stand for it, usually taken elsewhere. Where that
one has no open licence, or one that forbids changes (a pin cuts the photo round), the newest confirmed photo from the park takes its
place. Two of the 831 kinds have
neither. They get a question mark, and so do unconfirmed sightings, because a photo would make the name look certain.

Sightings whose pins would cover each other share one pin with their number (`web/src/map/pins.ts`). Its ring is divided by the groups
inside, with at least a twelfth for each, so it shows which groups are there and only roughly how many. A tap moves closer until the
sightings part. Those on one spot open together, newest first. From zoom 16 on, dots mark each exact place as well.
Small photos (75 pixels) load when a pin first needs them. The panel of a sighting names the author and licence of the pin's photo.

## Limits

- **Dots show where people looked.** Paths, ponds and flowering seasons are over-represented. An empty spot is not an absence.
- One animal can be reported many times, by several people.
- 100 m is wide in a park. A dot can stand on the wrong side of a path or pond.
- The layer does not update by itself.
- **Licences:** more than half of the records and photos allow non-commercial use only. For a commercial use, those have to go;
  the licence of every record is in the file.
