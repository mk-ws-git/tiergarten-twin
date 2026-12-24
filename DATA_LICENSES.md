# Licences of data and pictures

The [MIT licence](LICENSE) covers the code only. Data and pictures in `web/public/data` and `data/processed` keep the licence of
their source. Methods, dates and links to every dataset are in [docs/data-inventory.md](docs/data-inventory.md).

## Data by licence

| Files in `web/public/data` | Source | Licence |
|---|---|---|
| `boundary`, `paths`, `water`, `vegetation`, `furniture`, `context_*`, `register_gaps`, `bus_stops`, `stops`, `rail_tracks`, `railway`, `access`, `walks`, `lamps`, `flower_beds`, `places`, `scene`, `habitat_ponds*`, `runoff_*`, `risk*`, `tree_kind_areas`, `resilience_areas` | © OpenStreetMap contributors, through Overture Maps Foundation, partly combined with the sources below | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the credit, and share a changed database under the same licence |
| `trees`, `tree_kinds`, `tree_benefits`, `resilience`, `since_1953`, `official_parcels`, `buildings_3d`, `aerial_*`, `terrain/`, `slope`, `vegetation_height`, `shade/`, `sun_hours`, `heat_model`, other `habitat_*` | Geoportal Berlin: Baumbestand, Grünanlagenbestand, 3D-Gebäudemodelle LoD2, TrueDOP20RGB 2025, ATKIS DGM and DOM, Vegetationshöhen 2020, Klimaanalysekarten 2022, Biotoptypen 2024, Wasserhaushalt 2022, Öffentliche Beleuchtung | [Datenlizenz Deutschland Zero 2.0](https://www.govdata.de/dl-de/zero-2-0) |
| Comparison figures in `runoff_stats` | Starkregenhinweiskarte, © BKG (2025) | [Datenlizenz Deutschland Attribution 2.0](https://www.govdata.de/dl-de/by-2-0) |
| `sentinel2`, `drought/` | Contains modified Copernicus Sentinel data 2018 to 2026 | [Copernicus terms](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice) |
| Rain in `drought.json` | Deutscher Wetterdienst, through Bright Sky | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `heat_measured` | Landsat 8 courtesy of the U.S. Geological Survey | Public domain |
| Drought scores in `resilience` | Niinemets and Valladares 2006, from [Zenodo 10218710](https://zenodo.org/records/10218710) | CC BY 4.0 |
| Some plants in `flower_beds` | Pl@ntNet, through [GBIF](https://doi.org/10.15468/mma2ec) | CC BY 4.0 |
| `sightings`, `wildlife`, `wild_seasons` | iNaturalist contributors, [iNaturalist Research-grade Observations](https://doi.org/10.15468/ab3s5x) through GBIF.org, read on 24 December 2026, and iNaturalist for those not confirmed yet | Each record has its own, see below |

A file made from several sources follows the strictest of them. `data/processed/tiergarten.gpkg` contains OpenStreetMap layers, so
ODbL 1.0 applies to it.

**Wildlife records.** `sightings.json` names the observer and licence of every record: CC0, CC BY, CC BY-SA, CC BY-NC or CC BY-NC-SA.
More than half allow non-commercial use only, so take those out before any commercial use. Records whose licence forbids changes
are left out. The photos are not in this repository; the map loads them from iNaturalist and shows author and licence with each.

## Services the map asks while it runs

| Service | For | Terms |
|---|---|---|
| [Bright Sky](https://brightsky.dev/) | Weather of the Deutscher Wetterdienst | CC BY 4.0 |
| [Open-Meteo](https://open-meteo.com/) | Snow depth of the ICON model | Data CC BY 4.0; the free service is for non-commercial use |
| [transport.rest](https://v6.vbb.transport.rest/) | Times and delays of VBB Verkehrsverbund Berlin-Brandenburg | None stated |
| iNaturalist's photo store | Photos of plants and animals | Shown with each photo |

## Photographs and old maps

Files in `web/public/data/photos`. All were made smaller, and those marked "cropped" show only a part. The small copies (`_small`) have the
same licence.

| File | Picture | Author | Licence |
|---|---|---|---|
| `y1860.jpg` | [The gate from the park, 1860](https://commons.wikimedia.org/wiki/File:1860ca_Brandenburger_Tor.jpg) | unknown | Public domain |
| `y1879.jpg` | [Kemperplatz and the Siegesallee, 1879](https://commons.wikimedia.org/wiki/File:Wrangelbrunnen,_Berlin_1879.jpg) | Photographische Gesellschaft | Public domain |
| `y1880.jpg` | [From the Victory Column, before the Reichstag, 1880](https://commons.wikimedia.org/wiki/File:K%C3%B6nigsplatz_Berlin,_um_1880.jpg) | Hermann Rückwardt | Public domain |
| `y1900.jpg` | [The Reichstag from the Victory Column, 1901](https://commons.wikimedia.org/wiki/File:Berlin_Reichstag_mit_Bismarck_Denkmal_um_1900.jpg) | unknown | Public domain |
| `y1904.jpg` | [The Richard Wagner Memorial, 1904](https://commons.wikimedia.org/wiki/File:Berlin_Richard_Wagner_Denkmal_1904.jpg) | unknown | Public domain |
| `y1933.jpg` | [Siegesallee in the snow, 1933](https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_102-15302,_Berlin,_Siegesallee_im_Schnee.jpg) | unknown, Bundesarchiv, Bild 102-15302 | [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/deed.en) |
| `y1936.jpg` | [Traffic at the gate, Olympic summer, 1936](https://commons.wikimedia.org/wiki/File:Bundesarchiv_B_145_Bild-P017193,_Berlin,_Olympiade,_Charlottenburger_Chaussee.jpg) | unknown, Bundesarchiv, B 145 Bild-P017193 | [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/deed.en) |
| `y1938.jpg` | [Widening the road through the park, 1938](https://commons.wikimedia.org/wiki/File:Berlin-_Ost_West-Achse_vom_Brandenburger_Tor_-_LABW_-_Staatsarchiv_Freiburg_W_134_Nr._013167a.jpeg) | Willy Pragher, Landesarchiv Baden-Württemberg, Staatsarchiv Freiburg W 134 Nr. 013167a | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `y1945.jpg` | [A canteen at the damaged gate, 1945](https://commons.wikimedia.org/wiki/File:Germany_Under_Allied_Occupation_BU8974.jpg) | Sergeant C. H. Hewitt, No 5 Army Film and Photographic Unit, Imperial War Museums BU 8974 | Public domain |
| `y1946.jpg` | [The ruined Reichstag, 1946](https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-V00397,_Berlin,_zerst%C3%B6rter_Reichstag.jpg), cropped | unknown, Bundesarchiv, Bild 183-V00397 | [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/deed.en) |
| `y1947.jpg` | [Vegetable plots in the park, 1947](https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-M1015-316,_Berlin,_Parzellen_im_Tiergarten.jpg) | Otto Donath, Bundesarchiv, Bild 183-M1015-316 | [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/deed.en) |
| `y1982.jpg` | [The Reichstag beside the Wall, 1982](https://commons.wikimedia.org/wiki/File:1982-05-26_Berlin_Reichstag.jpg) | Monster4711 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| `y1989.jpg` | [Crowds at the Wall, 1989](https://commons.wikimedia.org/wiki/File:BrandenburgerTorDezember1989.jpg) | SSGT F. Lee Corkran, US Department of Defense | Public domain |
| `gate_2011.jpg` | [The same side of the gate, from closer. 29 March 2011](https://commons.wikimedia.org/wiki/File:Berlin_Brandenburger_Tor_BW_1.jpg) | Berthold Werner | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `siegesallee_2003.jpg` | [The path that is left of the avenue. The exact spot is not recorded. December 2003](https://commons.wikimedia.org/wiki/File:Siegesallee_-_Original_Site,_2003.jpg) | Tonythepixel | Public domain |
| `reichstag_2023.jpg` | [The same direction, from the lawn. 4 May 2023](https://commons.wikimedia.org/wiki/File:Platz_der_Republik_2023.jpg) | Tobiasi0 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `reichstag_2021.jpg` | [The same front, from the lawn. 2 August 2021](https://commons.wikimedia.org/wiki/File:Reichstagsgeb%C3%A4ude_von_Westen.jpg) | Jörg Braukmann | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `wagner_2019.jpg` | [The memorial under its roof. 5 May 2019](https://commons.wikimedia.org/wiki/File:2019-05-05-Richard-Wagner-Denkmal-1.jpg) | Gunnar Klack | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |

Files in `web/public/data/history`. Each was turned and stretched to fit today's map. The pictures in `web/public/data/places` are cut out of these.

| File | Picture | Credit | Licence |
|---|---|---|---|
| `y1765.jpg` | [Plan of the royal park, 1765](https://commons.wikimedia.org/wiki/File:Geometrischer_plan_des_Koeniglichen_Thiergartens_vor_Berlin_1765.jpg) | Unknown author, Moll map collection, Moravian Library Brno, via Wikimedia Commons | Public domain |
| `y1835.jpg` | [Lenné’s design, 1835–37](https://commons.wikimedia.org/wiki/File:Tiergarten-Plan_von_Lenn%C3%A9,_1835_-05.jpg) | Peter Joseph Lenné, drawn by Gerhard Koeber, Landesarchiv Berlin, via Wikimedia Commons | Public domain |
| `y1910.jpg` | [Straube’s city map, 1910](https://gdi.berlin.de/geonetwork/srv/ger/catalog.search#/metadata/9271450c-f95a-358a-9cff-093484cb73ae) | Geoportal Berlin, Straubes Übersichtsplan | Datenlizenz Deutschland Zero 2.0 |
| `y1928.jpg` | [The park before the war, c. 1928](https://gdi.berlin.de/geonetwork/srv/ger/catalog.search#/metadata/bed1a566-7002-332a-bf87-f778b4f9fd5d) | Geoportal Berlin, Luftbilder 1928, Hansa Luftbild | Datenlizenz Deutschland Zero 2.0 |
| `y1953.jpg` | [After the trees were cut, 1953](https://gdi.berlin.de/geonetwork/srv/ger/catalog.search#/metadata/5a600fb6-cb83-38d2-8a46-baf44e8b4fd2) | Geoportal Berlin, Luftbilder 1953 | Datenlizenz Deutschland Zero 2.0 |
| `y2025.jpg` | [Today, 2025](https://gdi.berlin.de/services/wms/truedop_2025_sommer?request=GetCapabilities&service=WMS) | Geoportal Berlin, TrueDOP 2025 | Datenlizenz Deutschland Zero 2.0 |

## Fonts

Instrument Sans and Newsreader come with the npm packages `@fontsource-variable`, under the [SIL Open Font License 1.1](https://openfontlicense.org/).
