# Habitat connections

**Question:** if an animal can cross at most so many metres of other ground, which patches of its habitat can it
reach, and which stretch is missing between the groups?

This is an estimate from distance on a map. No animal was observed, and the data does not say which species live here.

| Part | Status |
|---|---|
| Habitat type and outline | **Mapped** by the city, Biotoptypen 2024 |
| Distance between patches | **Calculated** from the outlines, edge to edge |
| Link or gap | **Estimated**: depends on the crossing distance you choose |

## Results

Groups of patches inside the park, and the share of the habitat's area in the largest group.
Bold is the distance that the map starts with.

| Habitat | Area in the park | 20 m | 50 m | 100 m | 150 m | 200 m | 300 m |
|---|---|---|---|---|---|---|---|
| Woodland (starts at 46 m: 3 groups, 99.7 %) | 99.6 ha | 29, 52 % | 3, 99.7 % | 1 | 1 | 1 | 1 |
| Meadow and tall herbs | 2.1 ha | 47, 11 % | 33, 15 % | 14, 39 % | **9, 74 %** | 6, 80 % | 2, 100 % |
| Meadow with species-rich lawns | 15.5 ha | 87, 11 % | 34, 13 % | 4, 85 % | **1** | 1 | 1 |
| Ponds and ditches | 10.5 ha | 11, 39 % | 8, 55 % | **8, 55 %** | 8, 55 % | 8, 55 % | 7, 55 % |

At 300 m the second group of meadow is a narrow strip that is mapped as a line, so it has no recorded area.

- **Woodland is one network** from about 50 m. Only two small patches at the western tip stand apart.
- **Real meadow is rare and scattered.** It takes up about 1 % of the park. Together with species-rich park lawns it becomes one
  network at 150 m, so those lawns matter as stepping stones. Whether they flower depends on mowing, which the map does not record.
- **Ponds are cut by roads, not by distance.** Between 50 and 200 m nothing changes, because the short remaining gaps
  cross main roads.

## How it works

`pipeline/tiergarten/habitats.py`, run alone with `tiergarten habitats`.

1. Mapped areas of the wanted types that lie within 2 m of each other become one patch.
2. The shortest straight line between every two patches is measured, edge to edge.
3. Only the shortest set of lines that still joins all patches is kept (a minimum spanning tree). For any distance, the
   lines up to that length are the links and the longer ones are the gaps. That is why one small file serves the whole slider.
4. For ponds, a line over a main road (primary, secondary or tertiary in OpenStreetMap), the canal or the Spree is
   never a link.
5. Patches up to 100 m outside the park are used only where they serve as stepping stones. Their area is not counted.

| Habitat | Codes in Berlin's list of habitat types |
|---|---|
| Woodland | 08 woods, 073 layered stands, 0719 woods along water |
| Meadow and tall herbs | 0511 fresh meadows, 0514 tall herbs, 0320, 0322 and 0324 wild ground with lasting plants |
| Species-rich lawn | 05161 |
| Ponds and ditches | 02 standing water and reeds, built basins included, 0113 ditches |

Left out by choice: groups of a few trees (0715), rows of trees, flower beds (1027), trampled and species-poor lawn, and yearly weeds on
disturbed soil (0323).

## Where the distances come from

They are starting points from single studies elsewhere, not measurements from the Tiergarten.

| Habitat | Start | Source |
|---|---|---|
| Woodland | 46 m | [Experiment in Scotland](https://eprints.soton.ac.uk/39471): longest gap crossed ranged from 46 m (goldcrest) to 150 m (chaffinch) |
| Meadow | 150 m | [Hofmann, Fleischmann and Renner 2020](https://doi.org/10.3897/jhr.77.51182), Munich: small wild bees flew 73 to 121 m on average, so flowers and nests should be at most about 150 m apart |
| Ponds | 100 m | [Müllner 2001](https://www.zobodat.at/pdf/Rana_SH_4_0279-0293.pdf), Lower Saxony: adult newts of two species stayed within about 50 m of the pond, some young ones reached a fence 90 to 100 m away |

A [Swiss study on amphibians](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10627463/) warns that results depend strongly on the distance
chosen and that field studies tend to miss the longest journeys. This is why the map has a slider.

## Limits

- **Age.** Most of the park was mapped on site between 2003 and 2013. The city checked it on aerial photos of 2023, where
  changes under trees or in the mix of plants cannot always be seen.
- **Size.** The usual minimum is 1,000 m² for areas and 100 m for lines, so small flower patches are often missing.
- **Quality.** Two patches count the same whether they are rich or poor in species.
- **Straight lines.** Hedges, light, dogs, visitors and buildings are not considered. Main roads count only for ponds.
- **Culverts and bridges are not in the data.** Water that passes under a road may link two ponds that the map shows as cut off.
