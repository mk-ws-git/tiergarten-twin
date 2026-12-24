# Ponds and gardens: everything about one place

Tap a pond or garden, choose it under "Search" or find it by name, and one panel shows its sightings, trees, history and
summer heat together. There are nine waters and five gardens. The list is in `pipeline/places.yaml`;
`pipeline/tiergarten/places.py` turns it into `web/public/data/places.json` and small pictures in `web/public/data/places/`.
Rebuild alone with `tiergarten places`. It needs an earlier build with shade and heat, and the history pictures.

## What is linked, and how

| Part | Where it comes from | Counted or averaged |
|---|---|---|
| Sightings | iNaturalist, confirmed only, all years | In the browser (`web/src/places/placeFacts.ts`), inside the outline and 20 m around it, so they always fit the newest `sightings.json` |
| Trees | Berlin tree register | In the same zone of 20 m |
| Summer heat | Landsat 8 (measured, difference from the park's average) and the city's climate model (modelled, 21 June, 14:00) | Mean of the cells in the zone |
| Direct sun | Our shade model for 21 June | The same |
| History | The plans of 1765, 1835–37 and 1910, the photos of about 1928, 1953 and 2025 | The same spot cut out of each, with today's outline in blue |

The dashed line on the map is the zone. A pond can share trees and sightings with the next place, so the counts must not be added up.

## Limits

- **Sightings** show where people looked. A position can be up to 100 m off, which is more than some ponds are wide.
- **Trees** are the registered ones. In the Rosengarten 51% of the zone is woodland without a registered tree, so the
  panel says "Incomplete" instead of letting three trees look like the truth. That label appears from 10%.
- **Heat** is seen in about 100 m. For places under 1.6 ha (two cells of 90 m) the panel says that the value is that of the
  neighbourhood. Measured and modelled values come from different methods and are never compared.
- **History**: what each picture shows was read by eye by us and is written that way. Facts beyond the pictures carry
  their source. A year is left out where the plan is blank. The old plans can be several metres off.
- Six waters have no name in OpenStreetMap. Their names only describe where they lie, and the panel says so.

## Where sources disagree

| Question | Sources | What the panel says |
|---|---|---|
| Opening of the Englischer Garten | 25 or 29 May 1952 | May 1952 |
| Rebuilding of the Venusbassin | 2008/2009 or 2011 | No year |
| Designer of the Rosengarten | Freudemann or Lambert | "Probably" Freudemann, with the source |

## Left out

- Rhododendronhain: its outline is mapped nowhere.
- The basin of the Sinti and Roma memorial: a memorial, not a pond.
- Rose beds by the Landwehrkanal: they open their own panel for plant beds.
