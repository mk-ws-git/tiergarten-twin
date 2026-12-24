# Where rain would run and gather

**Modelled, not measured, and not a flood forecast.** The model knows the shape of the ground. It does not know
drains, pipes under paths, pumps, the amount of rain, or time.

## Method

| Step | What happens | Why |
|---|---|---|
| Ground | 1 m terrain averaged to 2 m. Buildings are walls. Ponds, canals and the window's edge are outlets | 2 m calms measuring noise; water in a pond has arrived |
| Fill | "Priority flood" raises every hollow to the level where it would spill over | Gives depth and volume |
| Follow | Each cell passes its water to one neighbour, and hollows keep theirs | Gives the land that drains into each hollow |
| Select | Hollows of at least 20 cm depth, 4 m², 2 m³ and 200 m² catchment | The limits Berliner Wasserbetriebe use for the city's own map |
| Repeat | 20 more runs with random height errors | Shows which results survive |

Paths are drawn where at least 2,500 m² of land drains through. That limit is our choice.

## Results

- 159 hollows. Filled to the brim they would cover 17.5 % of the park's land.
- 67 % of the land drains into a hollow, 33 % into a pond or canal.
- 146 of the 159 would fill with 100 mm of rain or less, if nothing soaked in.

## How far to trust it

- **Hollows: fairly well.** The city states a height error of up to 15 cm for 95 % of points on flat, open ground.
  With errors of that size, 93 of 159 hollows came back in at least 80 % of the runs. Under dense trees the real
  error may be larger. That neighbouring errors go together over about 5 m is our assumption.
- **Flow paths: poorly.** On average a stretch came back within 4 m in 41 % of the runs. They show a direction.
- **Compared with the official simulation** (Starkregenhinweiskarte, 100 mm in one hour): 89 % of the hollow area
  lies under at least 10 cm of water there, against 32 % of the whole park. It also starts from the city's
  terrain and also leaves out soil and drains, so it confirms the method, not the real park.

## What the soil data adds

The soil map gives one value for all 18 blocks of the park: 250 cm a day, about 104 mm an hour, for medium sand
when wet. The blocks are 3.3 % sealed on average. Taken at face value, almost all rain soaks in where it falls. So soil does
not change the pattern on the map. It changes how to read it: hollows and paths matter where the ground is
trodden hard, frozen or already full. A soil survey or a visit after heavy rain would be the real test.

Hollows on streets may be drained by gullies. Data on drains has not been looked for yet.
