# Walking times, gentle ways and shaded benches

**Calculated from maps, not checked on site.** It is a first look, not a statement that a way is accessible.

## Method

| Step | What happens | Why |
|---|---|---|
| Network | OpenStreetMap ways (Overture, release 2026-12-16.0) are cut where they meet, where surface or access changes, and every 20 m | Two lines that only cross on the map, such as a path and a bridge, are not joined |
| Access | Ways closed to walkers, private ways and ways for customers only are left out | Visitors cannot use them |
| Large streets | Not walkable themselves. People cross only at mapped crossings | The pavements beside them are mapped as ways of their own |
| Entrances | Points where a way crosses the outer edge of the park. Points less than 25 m apart count as one | No official list of entrances was looked for. Streets through the park are no edge |
| Slope | Height difference in the 1 m terrain over at least 10 m | Over shorter distances the height error would decide |
| Shortest walk | Dijkstra's method, in the browser | Start and pace can change without a server |
| Benches | The shade model, read at each mapped bench at every full hour from 06:00 to 20:00 | Same day and assumptions as the shade layer |

**Paces.** 5 km/h is our assumption for a usual walk. 3.4 km/h (0.94 m/s) is the average that a
[Swiss study](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5536437/) measured for people of 80 and older.

**Slope limits.** Up to 3 %, or up to 6 % with level places to rest at most 10 m apart. We read these values in
[slides on DIN 18040-3](https://assets.adac.de/image/upload/v1709634444/ADAC-eV/KOR/Text/PDF/04-expertenreihe2024-selbstbestimmt-barrierefrei-unterwegs-rebstock-adac_bmjb07.pdf)
(slide 15, draft of 2023), not in the standard itself, which has to be bought.

## Results

- 50.1 km of ways inside the park, 76 entrances. Half of the ways lie within 191 m of an entrance, the farthest 693 m away.
- 23 % of the ways are paved with up to 3 % slope, 1 % paved with 3 to 6 %, 73 % not paved, 1 % steeper or steps, 2 % not known.
- 87 % of the paved ways up to 6 % can be reached from an entrance without leaving such ways.
- 302 of 460 benches are in shade at every full hour from 11:00 to 17:00 on 21 June, 83 at four to six of the seven hours, 75 at fewer.

## How far to trust it

- **Slopes: well enough for classes.** In 20 repeats with random height errors, 99 % of the length kept its class. The error size is the
  one used in `rain.md`. The park is flat and most ways are not paved at any slope, which helps.
- **Bridges and tunnels: not known.** The terrain model has only the ground.
- **Surfaces: coarse.** Overture has no value for cobbles, so "paved" can include rough stones. Gravel can be firm enough for a
  wheelchair when it is well kept. Neither can be told from the data.
- **Not in the data:** kerbs, single steps, sideways slope, width, damage, and waiting at traffic lights.
- **Benches:** only those in OpenStreetMap, placed by volunteers. A few metres of error can move a bench from sun to shade.
  The shade model takes crowns as solid and uses the vegetation of August 2020.
