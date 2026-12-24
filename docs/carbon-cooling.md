# Carbon and cooling of the trees

**Estimated, not measured.** Numbers, formulas and sources are in `pipeline/benefits.yaml`, the calculation is in
`pipeline/tiergarten/benefits.py`. Rebuild alone with `tiergarten benefits`.

## Carbon

| Result, registered trees only | Tonnes of carbon above ground |
|---|---|
| Middle estimate | 10,575, about 39,000 t of CO₂ |
| Low: forest formulas less 20 % for trees in the open | 8,460 |
| High: formulas also used beyond the thickest tree weighed for them | 12,544 |
| Check with another formula (Jenkins, as used for Berlin by Schreyer et al. 2014) | 10,700 |

**Method.** Trunk and height go into formulas fitted to felled and weighed German forest trees
([Vonderach et al. 2018](https://doi.org/10.1007/s13595-018-0728-4)). Beech, oak, maple (sycamore formula), ash and pine have
their own. Other trees borrow the beech or pine formula, scaled by
[wood density](https://www.ipcc-nggip.iges.or.jp/public/gpglulucf/gpglulucf_files/Chp3/Anx_3A_1_Data_Tables.pdf). Half of the dry wood is carbon.

**Limits**

- 1,321 trunks are thicker than any tree behind their formula. The map counts them as the thickest one that is covered.
  Some recorded trunks are doubtful: 26 exceed 6 m around, among them 13 to 23 m tall alders. They may be several stems added up.
- For one tree, an error of a quarter or more is normal. The paper's typical error is about 22 % for beech and 25 % for oak.
- 39 trees lack trunk or height and get no value. Trees missing from the register are not counted, so the park holds more.
- Not included: roots (the IPCC gives about a quarter on top for broadleaved forest), soil, dead wood, and yearly growth. The
  register has one date only, so growth cannot be read from it.

## Cooling

| Result, average day from mid-May to October | Range |
|---|---|
| Water given off per m² of crown | 0.7 to 1.7 litres |
| All canopy, 133 ha | 933 to 2,267 m³ of water |
| Heat this takes up, 0.68 kWh per litre | 635 to 1,541 MWh |

**Where the range comes from**

- Low: lime trees in Munich streets, 1.9 kW from 9:00 to 18:00 with 35 m² of crown
  ([Rahman et al. 2019](https://doi.org/10.1007/s11252-019-00853-x)), which is 0.7 litres per m². The driest of five beech plots in
  Luxembourg gives the same, 115 mm in 173 days ([Renner et al. 2016](https://doi.org/10.5194/hess-20-2063-2016)).
- High: German beech forests, up to 300 mm a year (Schipka et al. 2005, as quoted by Renner et al.), spread over the same 173 days.
- Check: the city's [water balance 2022](https://www.berlin.de/umweltatlas/wasser/wasserhaushalt/2022/zusammenfassung/) has 552 mm evaporating
  in the park a year, from trees, lawns and soil. In summer the air could take up at most 2.8 mm a day.

**Limits**

- It is heat, not degrees. The temperature difference is in the layer "Surface heat, measured".
- No measurement from the Tiergarten itself was found. Dry summers lower the cooling; that is not included.
- The total uses the canopy seen from the air in 2020, so it includes trees that the register leaves out.
- Single trees use the recorded crown width (2,009 trees) or one estimated from the trunk. Most real crowns lie between 32 %
  narrower and 44 % wider than that estimate. All species count the same: Robinia gave off much less than lime in Munich,
  but too few species have been measured to tell them apart here.
