# Wildlife by habitat and by season

**Questions:** which species are seen in woodland, meadow and by water? Which habitat gaps matter to them? When do birds arrive
and plants flower?

| Part | Status |
|---|---|
| Sightings | **Observed** by people on iNaturalist, see `sightings.md` |
| Species that stand out in a habitat | **Compared** with others of their group. A link, not a cause |
| Gaps between habitats | **Estimated** from distance, see `habitats.md` |
| Arrival and flowering | **Estimated** from weekly counts in all of Berlin |

Run it with `tiergarten wildlife`, after `habitats` and `sightings`. Settings: `wildlife` and `phenology` in `config.yaml`.

## Habitats (`wildlife.py`)

"In the habitat" means inside for woodland, and within 20 m for water (ponds, ditches, canal, Spree) and meadows.
The last column is the share of all others in the same group.

| Habitat | Species or group | Here | Others |
|---|---|---|---|
| woodland | European Robin | 31 of 42 | 46 % |
| woodland | Eurasian Blue Tit | 21 of 27 | 46 % |
| woodland | Common Rough Woodlouse | 12 of 13 | 48 % |
| woodland | Songbirds and crows | 204 of 367 | 39 % |
| woodland | Woodlice | 33 of 40 | 45 % |
| woodland | Woodpeckers | 25 of 37 | 46 % |
| meadow_lawn | Butterflies and moths | 134 of 182 | 51 % |
| ponds | Grey Heron | 45 of 46 | 66 % |
| ponds | Mandarin Duck | 45 of 48 | 66 % |
| ponds | Red-eared Slider | 13 of 13 | 43 % |
| ponds | Rhododendron Leafhopper | 11 of 12 | 33 % |
| ponds | Mallard | 29 of 30 | 67 % |
| ponds | Canada Goose | 26 of 27 | 67 % |
| ponds | Black Alder | 9 of 9 | 41 % |
| ponds | Japanese Knotweed | 8 of 8 | 41 % |
| ponds | Ostrich Fern | 13 of 16 | 41 % |
| ponds | Eurasian Coot | 15 of 15 | 67 % |
| ponds | Ducks, geese and swans | 138 of 146 | 61 % |
| ponds | True bugs | 88 of 186 | 28 % |
| ponds | Dragonflies and damselflies | 14 of 17 | 33 % |

"meadow_lawn" is meadow together with species-rich lawn. For meadow alone nothing stood out.

1. Only confirmed sightings accurate to 25 m or better count: 3,928 of 6,362.
2. People follow paths and like ponds, so a plain count would call almost everything a water animal. Each species is therefore
   compared with its own group, whose sightings come from the same people in the same places.
3. Reports of one species by one person on one day count once. A plant counts once per 50 m square.
4. 86 species had at least 8 such records by 4 people in 5 places. The binomial test is corrected for that many tries
   (Benjamini and Hochberg, 5 % false finds), and a result must hold without the person who reported the species most.

### Do the gaps matter to them?

- **Ponds:** not to ducks and herons, which fly over the roads between the ponds. They would matter to frogs, toads and newts, but none has
  a confirmed, openly licensed sighting in the park. That can mean few animals or few people looking at night in spring.
- **Woodland:** hardly, because nearly all of it is one network.
- **Meadows:** probably to small wild bees, but too few were reported to test it. Butterflies and moths stand out only once
  species-rich lawns are counted, which supports keeping those lawns between the meadows.

## Seasons (`phenology.py`)

The park has one confirmed Swift and three Chiffchaffs, too few for a date. So the weekly counts are those of all Berlin, read from
iNaturalist's interface on 24 December 2026, for species confirmed in the park.

- Each week is divided by all birds, or all plants marked as in flower, reported in it. In late April the City Nature Challenge
  multiplies the reports, which would otherwise pull every date towards it.
- A bird is listed if less than 3 % of its year falls in winter (weeks 49 to 7) or in summer (weeks 22 to 31) and it has 40 reports.
  Its season is the middle 90 %.
- A flower needs 25 photos marked "flowers". Its season is the middle 80 %. 36 of 265 plants have enough.

| Bird | From | Until | Reports |
|---|---|---|---|
| Song Thrush | 8 March | 6 October | 367 |
| White Wagtail | 17 March | 24 August | 195 |
| Common Chiffchaff | 2 April | 11 October | 154 |
| Eurasian Blackcap | 4 April | 8 September | 403 |
| European Serin | 6 April | 30 October | 49 |
| Common Redstart | 15 April | 6 August | 251 |
| Common Nightingale | 17 April | 30 June | 541 |
| Barn Swallow | 23 April | 2 September | 183 |
| Common Swift | 3 May | 29 July | 143 |
| Icterine Warbler | 9 May | 8 August | 45 |
| Spotted Flycatcher | 13 May | 2 September | 117 |
| Goldcrest | 13 October | 11 March | 119 |
| Brambling | 23 October | 7 April | 62 |
| Eurasian Siskin | 1 November | 18 March | 133 |

The app says "mid-April" instead of a day, because the counts are weekly.

## Limits

- A species that nobody reports is missing here. It may still live in the park.
- Where a species was seen is not what it needs. The Rhododendron Leafhopper sits on shrubs that happen to stand by the water.
- A bird that falls silent is reported less: the Nightingale stays longer than July, and the Goldcrest may be here all summer.
- All years are taken together, so a shift of the seasons over the years does not show.
