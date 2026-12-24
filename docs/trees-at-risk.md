# Trees at risk, and today's trees on the ground of 1953

Two analyses under "Analysis". Settings are in `pipeline/config.yaml` under `risk` and `since_1953`.
Rebuild with `tiergarten risk` and `tiergarten since1953`.

## Trees at risk: where would losses matter most?

**A guide for where to look first, not a forecast.** Nobody examined the trees.

### Three signs per hectare

| Sign | It applies when | Hectares of 205 |
|---|---|---|
| Sensitive species | At least 33 % of the scored trees have a low drought tolerance (`tree-resilience.md`) | 59 |
| One age | At least 50 % of the trees were planted within 15 years, so they grow old together | 50 |
| Dry ground | At least 10 % of the trees stand on 10 m cells that are steadily less green in dry summers (`drought.md`) | 29 |

The signs are counted, not weighted, so that everyone can see why a hectare stands out. A dark outline marks hectares
where at least 100 m of path or one bench would also lose shade. **6 hectares have two or more signs and that outline.**

### Shade that would be lost

1. Vegetation of 2 m or more (August 2020) goes to the nearest registered tree, with distance measured in crown radii, up to two.
2. The crowns of all species with a low drought tolerance are removed.
3. The shade is cast again for each full hour from 11:00 to 17:00 on 21 June, with the same model as "Shade by the hour".

| | Now | Without them |
|---|---|---|
| Path area in shade, average of the hours | 85.7 % | 75.9 % |
| Benches in shade at every full hour, of 460 | 302 | 233 |

3.1 km of paths would lose at least half of their shade, and 62 benches at least two hours of it.

### How far to trust it

- **The limits of the signs are ours.** With stricter ones (38, 55 and 15 %) 2 hectares stand out, with looser ones (28, 45 and 8 %) 11.
- **The shade is a worst case for these species:** all are gone at once and nothing grows back.
- **Which canopy belongs to which tree is estimated.** With 1.5 or 2.5 crown radii instead of 2, paths would be in shade
  78.3 or 75.0 % of the time. Most crown widths are estimated from the trunk (`carbon-cooling.md`).
- 24 % of the canopy belongs to no registered tree. It stays standing here, so the real loss could be larger.
- **The satellite says little about the woods.** Dense crowns look green even when trees suffer. The third sign mostly marks
  trees on lawns, and its absence does not mean that trees are healthy.
- The first sign and the lost shade are linked, because both come from the same species. That is why the outline is not counted as a sign.
- Some planting years are doubtful, see below.

## Then and now: which trees stand on open ground of 1953?

| Ground in the photo of June 1953 | Trees | Share |
|---|---|---|
| Open | 4,753 | 35 % |
| Can't tell: something dark within 10 m | 7,677 | 56 % |
| Within 10 m of water, not judged | 1,259 | 9 % |

### Method

Crowns, shrubs and their shadows are darker than the ground around them. The step looks for places of 15 m² or more that are
at least 16 of 256 grey levels darker than the median within 48 m. A tree counts as standing on open ground only if there is no such
place within 10 m, because the photo lies up to 10 m off (`history.md`).

It works one way only. Ground that is not dark had no large crown. Dark places may be trees, but also shrubs, shadow or dark
ground, so they stay undecided.

### Checks

- **By eye:** of 60 random trees marked as open, 58 looked open. The other two lay on or beside a dark patch.
- **Other settings:** 23 % with a limit of 12 grey levels, 47 % with 20.

### A finding about the tree register

The register dates 862 of the compared trees before 1930. They would have been over 23 years old and large enough to see. Yet 281 of
them (33 %) stand on open ground, not much less than the 39 % of trees planted from 1954 on. So many of these early years are
probably wrong. That fits the [district's figure](https://www.berlin.de/ba-mitte/aktuelles/pressemitteilungen/2019/pressemitteilung.793720.php)
of about 700 trees left in 1949.

### Limits

- Young trees and thin crowns do not show in the photo. Open ground may already have been planted, since replanting began in 1949.
- It compares places, not trees: a dark place in 1953 does not mean that today's tree is the same one.
