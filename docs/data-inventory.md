# Data inventory

Checked on 23 December 2026.

**How to read the status**

- **In the map**: downloaded, processed and shown.
- **Service checked**: the service answered and its layers were read, but the data is not used yet.
- **Record read**: only the official metadata record was read.

All official Berlin datasets below use EPSG:25833 (ETRS89 / UTM 33N). Unless noted, the
licence is Datenlizenz Deutschland Zero 2.0, which allows any reuse without attribution.

## Priority datasets

| # | Need | Official dataset | Access | Resolution and date | Status |
|---|---|---|---|---|---|
| 1 | Park boundary | Grünanlagenbestand Berlin | [WFS](https://gdi.berlin.de/services/wfs/gruenanlagen?request=GetCapabilities&service=WFS), layer `gruenanlagen:gruenanlagen` ([attributes](https://gdi.berlin.de/data/gruenanlagen/docs/Datenformatbeschreibung_Gruenanlagen_Spielplaetze.pdf)) | Polygons with name, cadastral area, year built | **In the map** as a comparison outline |
| 2 | Terrain | [ATKIS DGM](https://gdi.berlin.de/geonetwork/srv/api/records/f0e8ff09-2887-3446-9c53-81dbc45af03c) | [Atom](https://gdi.berlin.de/data/dgm1/atom/), XYZ text, 2 × 2 km tiles | 1 m grid, heights in DHHN2016, revised 2025-12-18 | **In the map** |
| 3 | Trees | [Baumbestand Berlin](https://gdi.berlin.de/geonetwork/srv/api/records/48ad3a23-d974-3458-90b7-deb0d5941c0a) | [WFS](https://gdi.berlin.de/services/wfs/baumbestand?request=GetCapabilities&service=WFS) | Points, revised 2026-04-09 | **In the map** |
| 4 | Vegetation height | [Vegetationshöhen 2020](https://gdi.berlin.de/geonetwork/srv/api/records/e724b90e-ce12-4091-8058-5feab4793dd8) | [Atom raster](https://gdi.berlin.de/data/ua_vegetationshoehen_2020/atom/), WFS, WMS | 1 × 1 m, values in decimetres, flights August 2020 | **In the map** |
| 5 | Land cover | [Flächennutzung from 2021](https://gdi.berlin.de/geonetwork/srv/api/records/8e2a997c-1256-4721-b036-fc41104e58a9) | [WFS](https://gdi.berlin.de/services/wfs/ua_flaechennutzung?request=GetCapabilities&service=WFS) | City blocks, 1:5,000, revised 2026-02-13 | Record read |
| 5 | Habitats | [Biotoptypen 2024](https://www.berlin.de/umweltatlas/biotope/biotoptypen/2024/datengrundlage/) | [WFS](https://gdi.berlin.de/services/wfs/ua_biotoptypen_2024?request=GetCapabilities&service=WFS), layers `ac_biotoptypen_f`, `ab_biotoptypen_l`, `aa_biotoptypen_p` ([attributes](https://gdi.berlin.de/data/ua_biotoptypen_2024/docs/Datenformatbeschreibung_05_08_Biotoptypen2024.pdf)) | Areas, lines and points, 1:5,000, usually from 1,000 m². In the park 89 % mapped on site 2003 to 2013 and checked on 2023 aerial photos, 9 % mapped on site in 2025, 2 % from aerial photos only | **In the map**, see `habitats.md`. It replaces the [2013 edition](https://gdi.berlin.de/geonetwork/srv/api/records/98ce2765-f95b-39e4-a04e-aedaef2fbfb2) |
| 6 | Soil permeability | [kf value 2020](https://gdi.berlin.de/geonetwork/srv/api/records/58629e0e-03da-3e3c-8040-545be161ab35) | [WFS](https://gdi.berlin.de/services/wfs/ua_boden_kf_2020?request=GetCapabilities&service=WFS) | City blocks, 1:5,000, down to 1 m depth | **Used** by the rain model text. One value for the whole park: 250 cm a day |
| 6 | Sealed surfaces | [Versiegelung 2021](https://gdi.berlin.de/geonetwork/srv/api/records/2c8a769b-364e-4596-ace4-4c05cd8eb872) | WFS, WMS, [Atom raster](https://gdi.berlin.de/data/ua_versiegelung_2021/atom/) | City blocks in 10 % steps, from June 2021 imagery | **Used** by the rain model text |
| 6 | Heavy rain | [Starkregenhinweiskarte](https://gdi.berlin.de/geonetwork/srv/api/records/c1efdd0d-89e9-30a4-8499-daa71bb4442d) | [Atom raster](https://gdi.berlin.de/data/ua_srhk/atom/), WMS | 1 m, simulated water depth in cm, dl-de/by-2-0: credit BKG | **Used** only to compare, see `rain.md` |
| 7 | Water | [ATKIS standing water](https://gdi.berlin.de/geonetwork/geonetwork/api/records/05c98278-58c0-3bb8-9b1a-bb0e0c337098) | WFS on the older `fbinter` server, address to confirm | Polygons, revised 2024-04-19 | Record read |
| 8 | Aerial imagery | [TrueDOP20 summer 2025](https://gdi.berlin.de/geonetwork/srv/api/records/687d0f2e-e992-4c65-ba0e-d23f86850936) | [Atom](https://gdi.berlin.de/data/truedop_2025_sommer/atom/), 2 × 2 km tiles | 0.2 m, summer 2025; the map uses about 0.5 m | **In the map** |
| 9 | Lamps | Öffentliche Beleuchtung | [WFS](https://gdi.berlin.de/services/wfs/beleuchtung?request=GetCapabilities&service=WFS), layer `beleuchtung:beleuchtung` | Points with type, direction, power and state; no height | **In the map** |

Useful later: [surface model DOM](https://gdi.berlin.de/geonetwork/srv/api/records/b0e8e83e-e61a-3a37-8515-f6205c2bfe92)
(1 m), [LoD2 buildings](https://gdi.berlin.de/geonetwork/srv/api/records/3c7c49af-00a4-3bcd-bc00-20e7f0f1b7bf),
[climate analysis 2022](https://www.berlin.de/umweltatlas/klima/klimaanalyse/2022/download/).

### Tree attributes in the official register

Species and genus (German and botanical), species group, planting year, age, crown
diameter (m), trunk circumference (cm), height (m), district, owner. No field for tree
condition is described. Source: [format description](https://gdi.berlin.de/data/baumbestand/docs/Datenformatbeschreibung_Baeume.pdf).

## In the map now

| Layer | Source | Date | Licence |
|---|---|---|---|
| Boundary, paths, water, vegetation areas, furniture, buildings, streets | OpenStreetMap through [Overture Maps](https://docs.overturemaps.org/), release 2026-12-16.0 | Each object carries its last edit date | ODbL 1.0: credit is required, and a published derived database must stay ODbL |
| Trees | Berlin tree register, layer `baumbestand:anlagenbaeume` | Revised 9 April 2026 | Zero 2.0 |
| Heights and slope | ATKIS DGM 1 m, 12 tiles | Revised 18 December 2025 | Zero 2.0 |
| Vegetation height and canopy | Vegetationshöhen 2020, 1 m raster | Flights August 2020 | Zero 2.0 |
| Hollows and flow paths | Calculated here from ATKIS DGM 1 m | Terrain revised 18 December 2025 | Zero 2.0 |
| Habitat patches | Biotoptypen 2024 (Umweltatlas) | Mapped 2003 to 2025, see above | Zero 2.0 |
| Habitat links and gaps | **Estimated** here from distance. The pond version also uses OpenStreetMap roads | As above | Zero 2.0; the pond version ODbL 1.0 |
| 3D buildings | [LoD2 model](https://gdi.berlin.de/data/a_lod2/atom/), CityGML, 35 tiles of 1 km | Revised 26 March 2026 | Zero 2.0 |
| Aerial photo | TrueDOP20 RGB, through WMS | Summer 2025 | Zero 2.0 |
| Shade by the hour, hours of sun | **Modelled** from the vegetation heights 2020 and the LoD2 buildings (`pipeline/tiergarten/shade.py`) | For 21 June | Zero 2.0 |
| Walking times, paved and gentle ways | **Calculated** here from OpenStreetMap ways and ATKIS DGM 1 m, see `access.md` | Overture release 2026-12-16.0 | ODbL 1.0 |
| Walks from stations and stops | **Calculated** here from OpenStreetMap ways, stations and stops, ATKIS DGM 1 m and our shade model, see `any-spot-and-walks.md` | Overture release 2026-12-16.0 | ODbL 1.0 |
| Surface heat, modelled | [Klimaanalysekarten 2022](https://gdi.berlin.de/data/ua_klimaanalyse_2022/atom/), 14:00, 10 m cells ([method](https://www.berlin.de/umweltatlas/klima/klimaanalyse/2022/methode/)) | Published June 2024 | Zero 2.0 |
| Surface heat, measured | [Landsat 8 band 10](https://developers.google.com/earth-engine/datasets/catalog/LANDSAT_LC08_C02_T1), Collection 1, from Google's public copy | 10 clear days, June to August, 2018 to 2021 | Public domain; USGS asks for credit |
| Greenness by summer | Sentinel-2 L2A, 54 images, 10 m. **Derived index**, see `drought.md` | 15 July to 31 August, 2018 to 2026 | Free use with Copernicus credit |
| Rain by summer | German Weather Service station Berlin-Dahlem, through Bright Sky | April to August, 2018 to 2026 | CC BY 4.0 |
| Carbon and cooling of the trees | **Estimated** here from the tree register, the canopy of 2020 and published formulas, see `carbon-cooling.md`. Compared with [Wasserhaushalt 2022](https://gdi.berlin.de/services/wfs/ua_wasserhaushalt_2022?request=GetCapabilities&service=WFS) | As the sources | Zero 2.0 |
| Flower beds | OpenStreetMap, habitat map 2024, traced from TrueDOP 2025, plant lists from public sources and sightings on [GBIF](https://doi.org/10.15468/mma2ec), see `flower-beds.md` | 2015 to 2026 | ODbL, Zero 2.0, CC BY 4.0 |
| Bus stops | OpenStreetMap through Overture Maps, see `live-traffic.md` | Release 2026-12-16.0 | ODbL 1.0 |
| Trains and buses | VBB times and delays through [transport.rest](https://v6.vbb.transport.rest/). **Estimated positions**, see `live-traffic.md` | Live, asked every 30 s | None stated by the service |
| Satellite background | Sentinel-2 L2A, scene S2A_33UUU_20260827_0_L2A, 10 m | 27 August 2026 | Free use with Copernicus credit |

A few background buildings come from Esri Community Maps and Microsoft through Overture.

## What the tree register holds for the park

13,689 trees lie inside the park outline or the official parcels.

| Attribute | Trees with a value |
|---|---|
| Species | 13,689 |
| Trunk circumference | 13,684 |
| Planting year | 13,677 |
| Height | 13,651 |
| Crown diameter | 2,009 |

The register writes 0 where a value is missing. The pipeline turns 0 into "Not recorded".
It does not say whether heights and years were measured or estimated.

## Canopy cover

74.0 % of the park had vegetation of 5 m or taller in August 2020. This is an estimate:

- The city calculated the heights from overlapping aerial photographs minus the ground
  model. They are not field measurements, and nothing under the crowns is visible.
- The 5 m limit is our choice. With 3 m the result is 75.4 %, so it hardly matters.
- It shows 2020. Trees felled, planted or grown since then are not in it.
- At the 13,651 registered trees with a height, the raster is typically 0.5 m lower (median).
  Single trees differ more: for 80 % of them the difference lies between 5.6 m lower and
  4.5 m higher. Use the raster for areas, not for the height of one tree.
- The raster never goes above 35 m, so taller trees would show as 35 m.

## What the 3D view shows, and what it does not know

| Part | Status |
|---|---|
| Building shape and height | Official model, 6,766 buildings within 700 m of the park. Ground is drawn flat |
| Height of 331 structures under trees | Usual height for their type. The model has the treetop as the roof there: the 2020 vegetation raster shows trees of about the same height, or the structure is a garage, shed or memorial over 6 m, or a zoo house over 10 m |
| Roof colours | Read from the 2025 aerial photo at 1 m per pixel, one colour per building |
| Registered trees | Recorded position and height. Crown width recorded for 2,009 trees; the rest are drawn at 45 % of the height, the median of those 2,009 |
| 6,126 grey-green trees | **Estimated**: high points of the 2020 height raster, only where the register lists no trees or outside the park. No species, no exact count |
| Sun and shadows | Calculated for the chosen time; shadows are not lengthened further when the sun is below 6° |
| Weather | German Weather Service through Bright Sky when reachable, otherwise a preview chosen by hand |
| Snow falling | Same station report as the weather: observed at the nearest station that reports, not in the park |
| Snow depth on the ground | **Estimated**: ICON weather model of the German Weather Service, through Open-Meteo (CC BY 4.0, free for non-commercial use up to 10,000 calls a day). ICON-D2 has cells of about 2 km. Asked every 10 minutes |
| Snow on trees, roofs and paths | **Illustration**: trees by our own rule from 48 hours of modelled snowfall and temperature, paths and roads partly cleared by a fixed share |
| Bridges | **Shaped by hand** on the city model's places and deck heights, with published sizes where they exist; looks from photos or a usual form. See `bridges.md` |
| S-Bahn and mainline viaduct | Track lines from OpenStreetMap, **heights measured** in the city's 1 m surface model of 2025 (DOM1, Datenlizenz Deutschland Zero 2.0). Arches, shop fronts, columns and masts are **illustrations**. See `railway.md` |
| Twelve monuments, with the Brandenburg Gate and the Siegessäule | **Shaped by hand** on the city's outlines and published main sizes; details are illustrations. See `monuments.md` |
| 13 old photos from the ground | Wikimedia Commons, public domain, CC0, CC BY or CC BY-SA; author and source stored with each. Their spots are **calculated** or **estimated** here, see `photos.md` |
| Hollows and flow paths for rain | **Modelled** from the terrain. Not a flood forecast, no water was measured. See `rain.md` |
| Wall colours, windows (chosen by the use that the model records), night lights in buildings, summer leaves, rain pattern | Decoration |

## Shade and summer heat: what the data can and cannot say

**Which surface temperature data exists**

| Source | Kind | Resolution | Date | Used |
|---|---|---|---|---|
| City climate analysis 2022 | **Model** of a typical hot, cloudless 21 June | 10 m | Published 2024 | Yes |
| Landsat 8, band 10 | **Measured** heat radiation around noon | About 100 m, delivered as 30 m | 2018 to 2021 | Yes, averaged to 90 m |
| Landsat Collection 2 surface temperature | Measured and corrected | About 100 m | Until today | No: the download needs an account |
| Oberflächentemperaturen 1991 and 2000 (Umweltatlas) | Measured | Not checked | 1991, 2000 | No, too old |

No source measures temperature finely enough to compare single paths, lawns or groups of trees.
The fine picture is a model and the measured picture is coarse.

- **City model.** Ground in shade most of the day has a median of 26.3 °C at 14:00, ground with 7 or more
  hours of sun 32.2 °C. Trees are an input of the model, so this is an assumption at work, not evidence.
- **Satellite.** The pattern repeats from day to day. The ring of 250 m around the park is 3.3 °C warmer than the park.
  Inside the park, cells with 4 or more hours of sun are 1.5 °C warmer than cells with less than 1.5 hours, but only
  6 cells are that sunny. Over 98 cells, sun hours and heat are only moderately linked (r = 0.39). Water, sealed ground and
  the edge of the city matter too, and over woodland the sensor sees treetops, not the ground.
- Satellite values are not corrected for the air and for how well each surface radiates. The map therefore shows
  differences from the park's average, never absolute temperatures.

**How the shade is calculated.** From every square metre of ground a line runs towards the sun. If a crown or a building is in the
way, the ground is in shade. Every half hour from 06:00 to 20:00, for 21 June. Assumptions:

- Crowns let no light through. The [SOLWEIG model](https://umep-docs.readthedocs.io/en/latest/processor/Outdoor%20Thermal%20Comfort%20SOLWEIG.html) lets 3 % through by default, so real shade is a little lighter.
- Crowns start at 25 % of the tree's height, the default of the same model. With 0 % the shaded land at 14:00 is 86.8 %, with 50 % it is
  82.7 %, instead of 85.4 %.
- The ground is flat and there are no clouds. Hand-shaped monuments are not included.
- The vegetation is that of August 2020, and the height raster is unreliable for single trees. Use the result for areas.

## Known gaps

1. **The register is empty in parts of the park.** 13.4 ha of mapped woodland has no
   registered tree within 30 m, mainly in the far east and in one block north of the
   centre. The edges are straight, which suggests areas not yet recorded rather than areas
   without trees. The 2020 height raster supports this: vegetation of
   5 m or taller covered 92 % of these areas. Why the register is empty there is still a
   guess; the Mitte district parks office could confirm it. Until
   then, tree counts must not be read as totals for the whole park.
2. **Crown diameter is known for only 15 % of the trees.** Canopy cover therefore
   comes from the vegetation height raster, not from crown circles.
3. **Three park areas exist.** The OpenStreetMap outline measures 180.2 ha. The city's 13
   parcels named Großer Tiergarten add up to 169.7 ha, but leave out most ponds and some
   gardens. [Wikipedia](https://de.wikipedia.org/wiki/Gro%C3%9Fer_Tiergarten) gives 210 ha. The map uses
   the OpenStreetMap outline because it includes the water.
4. **Slope shares include ponds,** which count as flat ground. Slopes use 5 m cells, so
   short steps and kerbs do not show.
5. **Mapped woodland is not canopy cover.** The 58 % figure is the area drawn as woodland.
   Canopy cover, measured from above, is 74 %, because crowns also stand over lawns, paths
   and the edges of ponds.
6. **Soil, sealing and land use are per city block.** They may give one value for a large
   part of the park.
7. **Dates differ.** Vegetation heights are from 2020, imagery from 2025, trees from 2026.

Habitat connections have their own page: `habitats.md`. Old plans and aerial photos too: `history.md`.
