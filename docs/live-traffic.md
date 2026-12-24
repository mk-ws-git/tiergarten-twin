# Live trains, buses and bus stops

VBB, the transport association of Berlin and Brandenburg, publishes departure times with the delays reported so far. The free
service [transport.rest](https://v6.vbb.transport.rest/) passes them on. The browser asks it directly every 30 seconds while the
page is visible, so the map needs neither a server nor a key. If one address fails, the next question goes to a second one.

**Nobody publishes measured positions.** Everything between two stops is an estimate, and the map says so.

## What is what

| Part | Status | From |
|---|---|---|
| Line, destination, stops, times, delays | Reported | VBB. Without a live report only the timetable time is known, and the panel says so |
| Place of a train | **Estimated** here | It leaves at the reported time, speeds up, brakes and arrives at the reported time. The track is recorded, see `railway.md` |
| Place of a bus, and of a train without usable times | **Estimated** by the service | A place every 7 seconds for the next 70. Here these places are joined, with a bend at corners |
| Which of the two tracks | Usual | Trains keep to the right |
| Length and look of trains and buses | **Illustration** | Usual ones: eight cars of series 481, double-deck regional trains, ICE 4, buses with one or two decks by line |
| Place of the bus stops, shelter, bench, step-free access | Recorded | OpenStreetMap through Overture Maps, up to 700 m from the park. Missing entries stay unknown |
| Look of stops and shelters | **Illustration** | The usual sign with the H |

## How it behaves

- A new answer often moves the estimate. Trains and buses then catch up or wait. They never run backwards.
- Without an answer for 100 seconds they vanish. Nothing is drawn from the timetable alone.
- They always follow the real time, also when another hour is chosen under "Light".
- A bus that has not moved since the page opened is missing in 3D, because nothing tells which way it faces. The flat map shows it.
- Trains and buses in the tunnels under the park are left out.

## Limits

- The service estimates by the minute, so a vehicle can really be some hundred metres away.
- The service has no guarantee and states no licence. It allows 100 questions a minute.
- It ignores filters and takes the area only roughly, so each answer covers much of Berlin: about 140 kB on the way, or some
  16 MB for an hour of watching. Fewer results would cut off the S-Bahn and the buses. Both switches off stops the questions.
- VBB also publishes its data as GTFS Realtime under CC BY 4.0. That file covers the whole region, and VBB reports gaps in it since June 2026.

## Files

- `web/src/live/radar.ts` asks and reads, `trains.ts` and `buses.ts` say where everything is, `vehicleModels.ts` and `liveLayer.ts` draw it
- `web/src/live/Live.tsx` has the switches and the panel
- `pipeline/tiergarten/busstops.py` writes `web/public/data/bus_stops.json`. Rebuild alone with `tiergarten busstops`
