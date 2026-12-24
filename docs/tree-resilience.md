# Which trees may struggle with drought

**Estimated from the species, not from the health of any tree.** Nobody examined the trees for this.

## Method

| Step | What happens | Why |
|---|---|---|
| Names | Cultivar names are removed and three old names updated | "Acer platanoides 'Schwedleri'" is a Norway maple |
| Scores | Each species gets its drought tolerance score, 1 (very intolerant) to 5 (very tolerant) | One published scale for all species |
| Classes | Low below 2.5, medium below 3.5, high from 3.5 | Each score goes to the nearest name of the published scale |
| Hybrids | A class only if both parent species share it, otherwise "No score" | No value is invented |
| Hectares | Share of low-tolerance trees in hexagons of one hectare, only with 10 or more scored trees | Shows where the park relies on weak species |

Scores: Niinemets and Valladares (2006), *Ecological Monographs* 76:521–547. The pipeline reads them from the
[dataset by Tucker, Maguire and Tupinambá-Simões (2023)](https://doi.org/10.5281/zenodo.10218710), CC BY 4.0.
Trees: Baumbestand Berlin, revised 2026-04-09.

Rebuild with `tiergarten resilience`. Settings are in `pipeline/config.yaml`.

## Results, for the 13,689 registered trees

- 23 % low, 73 % medium, 1 % high, 2 % without a score.
- Beech makes up 76 % of the low group. Black alder (10 %) and silver birch (9 %) follow.
- English oak, beech and Norway maple are 57 % of all registered trees.
- 58 % of the trees with a planting year date from 1949 to 1979, so they grow old together.
- In 12 of 205 hectares, at least half of the scored trees have a low tolerance.

## How far to trust it

- **The line between low and medium matters a lot.** Most frequent species score between 2.4 and 2.95. With the line at 2.25,
  5 % of the trees would be low; at 2.75, 48 %. Beech, at 2.4, lies just below it.
- **Medium is not safe.** In [Berlin's forests](https://www.berlin.de/forsten/_assets/waldschutz/waldzustandsberichte/waldzustandsbericht_2026.pdf),
  80 % of the oaks had clearly damaged crowns in 2026. The report names moth caterpillars, drought, late frost and heat as
  possible causes. It covers forests, not this park.
- **Site is left out.** Soil, groundwater, age and health are not included. An alder beside a pond may never lack water.
- **The register has gaps** (see `data-inventory.md`), so shares describe registered trees, not the whole park.
- **Early planting years are doubtful.** The register dates 2,686 trees before 1945, but the
  [district](https://www.berlin.de/ba-mitte/aktuelles/pressemitteilungen/2019/pressemitteilung.793720.php) says only about
  700 were left when replanting began in 1949. Some years are probably estimates.
- **The 10-20-30 rule** (at most 10 % of one species, 20 % of one genus, 30 % of one family; Santamour 1990) is exceeded:
  24 %, 27 % and 44 %. It is a rule of thumb for city trees without
  [scientific proof of its limits](https://auf.isa-arbor.com/content/isa/43/1/1.full-text.print), and a historic woodland park need not follow it.
