# Drought over time

**Measured light and measured rain, turned into an index of greenness.** It shows areas of 10 m, not single trees,
and it does not measure water in the soil or the health of a plant.

## Method

| Step | What happens | Why |
|---|---|---|
| Rain | April to August, German Weather Service station Berlin-Dahlem, 7 km away | The nearest station with complete records for 2018 to 2026 |
| Groups | The three driest summers (2018, 2020, 2022) and the three wettest (2021, 2023, 2026) | Chosen by rain alone, not by how the park looked |
| Images | 54 Sentinel-2 images from 15 July to 31 August, with at least 80 % of the park clear | Late summer, when a dry spell has had time to show |
| Clouds | Clouds, shadows and 30 m around them are left out | Cloud edges are soft |
| Greenness | NDVI = (near-infrared − red) / (near-infrared + red), then the median of each summer | The median ignores single hazy days |
| Steady change | A cell counts only if **all three** dry summers were below **all three** wet ones, and by 0.03 or more on average | One odd summer cannot decide the result |

The dates and limits are our choice. They are in `pipeline/config.yaml`, section `drought`.

## Results

| | Lawns (16 ha) | Woods (58 ha) |
|---|---|---|
| Less green in all dry summers | 30 % | 2 % |
| Greener in all dry summers | 0.3 % | 0.6 % |
| Groupings of the nine summers with a loss as large | 3 % | 13 % |
| The same test with an index for water in leaves (NDMI) | 31 % | 5 % |
| Link between rain and greenness over nine summers | r = 0.69 | r = −0.06 |

- **Lawns** lose green in dry summers, and chance is an unlikely explanation.
- **Woods** show no steady change. That is not proof of health: the index hardly rises or falls once leaves are dense.

## How far to trust it

- **Dates matter.** With images from all of July and August, 18 % of the lawns lose green instead of 30 %, and 5 % of the
  groupings do as well. The direction is the same, the size is not certain.
- **Nine summers are few,** and the dry ones came mostly earlier than the wet ones. A slow change in care or use could
  add to the effect.
- Mowing, watering, events and building work change lawns too. No data on them has been looked for yet.
- Lawns and woods are the mapped OpenStreetMap areas, without the outer 10 m, because edge cells mix both.
- **2022 comes from another archive.** The reprocessed images (Collection 1) lack that summer in the public copy. The
  older archive was compared on days that both hold: with the same processing version the pixels are identical. The 2022
  images have version 04.00, the others 05.00 or later, so a small difference cannot be excluded. The image of
  16 August 2022 is left out: it is marked clear but hazy.

## Sources

- Sentinel-2 L2A: [Collection 1](https://registry.opendata.aws/sentinel-2-l2a-cogs/) and the older archive, both public
  copies on Amazon S3. Credit: contains modified Copernicus Sentinel data 2018 to 2026.
- Rain: Deutscher Wetterdienst through [Bright Sky](https://brightsky.dev/), CC BY 4.0.
