import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Buses, Route, bend } from "../src/live/buses.ts";
import { trainLines } from "../src/live/liveLayer.ts";
import { FRESH, type LonLat, degrees, legsOf, metres, readRadar, shortName } from "../src/live/radar.ts";
import type { TrackFile } from "../src/scene/railway.ts";
import { Fleet, covered } from "../src/live/trains.ts";
import { VehicleModels } from "../src/scene/vehicleModels.ts";
import * as THREE from "three";

const file: TrackFile = JSON.parse(readFileSync(new URL("../public/data/rail_tracks.json", import.meta.url), "utf8"));
const NOON = Date.parse("2026-12-24T12:00:00+01:00");
const iso = (seconds: number) => new Date(NOON + seconds * 1000).toISOString();

// Invented trains and buses in the service's format, at the real stations
const STATIONS = {
  zoo: ["900023201", "S+U Zoologischer Garten Bhf (Berlin)", 13.332711, 52.506921],
  tiergarten: ["900003103", "S Tiergarten (Berlin)", 13.336274, 52.514119],
  bellevue: ["900003102", "S Bellevue (Berlin)", 13.347098, 52.519951],
  main: ["900003201", "S+U Berlin Hauptbahnhof", 13.369072, 52.525607],
  spandau: ["900029101", "S+U Rathaus Spandau", 13.197898, 52.534794],
  potsdamer: ["900100020", "S+U Potsdamer Platz Bhf (Berlin)", 13.376454, 52.509337],
} as const;
type Name = keyof typeof STATIONS;
const stop = (name: Name) => { const [id, label, longitude, latitude] = STATIONS[name]; return { id, name: label, location: { longitude, latitude } }; };
const movement = (product: string, at: [number, number], calls: [Name, number | null, number | null, string?][], legs: [Name, Name][], tripId = product) => ({
  tripId, direction: "S Ahrensfelde (Berlin)", location: { longitude: at[0], latitude: at[1] }, line: { name: product === "bus" ? "100" : "7", product, operator: { name: "S-Bahn Berlin GmbH" } },
  nextStopovers: calls.map(([name, arrival, departure, platform]) => ({ stop: stop(name), arrival: arrival === null ? null : iso(arrival), departure: departure === null ? null : iso(departure), departureDelay: 60, departurePlatform: platform })),
  frames: legs.map(([a, b]) => ({ origin: stop(a), destination: stop(b) })),
});
/** Adds the estimated places, ten seconds apart. */
const timed = (one: ReturnType<typeof movement>, places: LonLat[]) => ({
  ...one, frames: places.map((_, i) => ({ ...one.frames[i] ?? one.frames.at(-1), t: i * 10_000 })),
  polyline: { features: places.map((coordinates) => ({ geometry: { coordinates } })) },
});
const eastbound = movement("suburban", [13.341, 52.5175], [["tiergarten", 0, 0], ["bellevue", 120, 120], ["main", 240, 240]], [["tiergarten", "bellevue"], ["tiergarten", "bellevue"], ["bellevue", "main"]]);

test("trams are left out, names are short, and an unexpected answer is an error", () => {
  const [train, ...others] = readRadar({ movements: [eastbound, movement("tram", [13.34, 52.51], [], [])] });
  assert.equal(others.length, 0);
  assert.equal(train.line, "S7");
  assert.equal(train.towards, "Ahrensfelde");
  assert.deepEqual(legsOf(train), [[0, 1], [1, 2]]);
  assert.equal(shortName("S+U Zoologischer Garten Bhf (Berlin)"), "Zoologischer Garten");
  assert.throws(() => readRadar({}));
});

test("a run starts and ends at rest", () => {
  assert.equal(covered(0, 100), 0);
  assert.equal(covered(100, 100), 1);
  assert.ok(Math.abs(covered(50, 100) - 0.5) < 1e-9);
  assert.ok(covered(5, 100) < 0.02);
  for (let t = 1; t <= 100; t++) assert.ok(covered(t, 100) >= covered(t - 1, 100));
});

test("a train leaves and arrives at its times, on the right-hand track, and waits in between", () => {
  const fleet = new Fleet(file);
  fleet.update(readRadar({ movements: [eastbound] }), NOON);
  const place = (name: Name) => fleet.tracks.find((t) => t.id === "sbahn_south")!.find([STATIONS[name][2], STATIONS[name][3]], 200)!;
  const [start] = fleet.at(NOON);
  assert.equal(start.track.id, "sbahn_south");
  assert.equal(start.way, 1);
  assert.ok(Math.abs(start.s - place("tiergarten")) < 1);
  let last = start.s;
  for (let t = 1; t <= 95; t++) {
    const [now] = fleet.at(NOON + t * 1000);
    assert.ok(now.s >= last && now.s - last < 25, `${now.s - last} m in one second`);
    last = now.s;
  }
  const [waiting] = fleet.at(NOON + 99_000);
  assert.equal(waiting.standing?.name, "Bellevue");
  assert.ok(Math.abs(waiting.s - place("bellevue")) < 5);
});

test("a new delay never moves a train backwards", () => {
  const fleet = new Fleet(file);
  fleet.update(readRadar({ movements: [eastbound] }), NOON);
  for (let t = 0; t <= 60; t++) fleet.at(NOON + t * 1000);
  const before = fleet.at(NOON + 60_000)[0].s;
  const later = movement("suburban", [13.341, 52.5175], [["tiergarten", 0, 20], ["bellevue", 200, 200]], [["tiergarten", "bellevue"]]);
  fleet.update(readRadar({ movements: [later] }), NOON + 60_000);
  assert.equal(fleet.at(NOON + 61_000)[0].s, before);
});

test("a long-distance train follows the reported place, and tunnel trains stay out", () => {
  const fleet = new Fleet(file);
  const express = movement("express", [13.36, 52.5222], [["main", null, 0, "13"], ["spandau", 700, null]], [["main", "spandau"], ["main", "spandau"]]);
  fleet.update(readRadar({ movements: [timed(express, [[13.3595, 52.5211], [13.3575, 52.5201]])] }), NOON);
  const first = fleet.at(NOON)[0];
  assert.equal(first.track.id, "mainline_north");
  assert.ok(fleet.at(NOON + 10_000)[0].s < first.s);
  const below = movement("express", [13.3692, 52.5251], [["main", null, 0, "5"], ["spandau", 700, null]], [["main", "spandau"]]);
  const south = movement("suburban", [13.3764, 52.5093], [["main", null, 0], ["potsdamer", 200, null]], [["main", "potsdamer"]]);
  fleet.update(readRadar({ movements: [below, south] }), NOON);
  assert.equal(fleet.at(NOON).length, 0);
});

test("without news, no train is shown", () => {
  const fleet = new Fleet(file);
  fleet.update(readRadar({ movements: [eastbound] }), NOON);
  assert.equal(fleet.at(NOON + FRESH).length, 1);
  assert.equal(fleet.at(NOON + FRESH + 1).length, 0);
});

test("trains have their real length on the map and all their cars in 3D", () => {
  const fleet = new Fleet(file);
  fleet.update(readRadar({ movements: [eastbound] }), NOON);
  const trains = fleet.at(NOON + 40_000);
  assert.ok(trainLines(trains, null).features[0].geometry.coordinates.length > 5);
  const models = new VehicleModels();
  const local = (at: number[]) => new THREE.Vector3(...metres(at), 0);
  const place = () => models.place({ trains, buses: [] }, null, local, () => 0);
  assert.equal(place()!.length, 1);
  const cars = models.group.children.filter((m) => m.visible).reduce((sum, m) => sum + (m as THREE.InstancedMesh).count, 0);
  assert.equal(cars, 16);   // eight bodies and their glass
  const [x, y, z] = trains[0].track.at(trains[0].s);
  assert.equal(models.hit(new THREE.Ray(local([x, y]).setZ(z + 50), new THREE.Vector3(0, 0, -1)))?.id, "suburban");
  assert.equal(place(), null);   // nothing moved
});

const near = (a: number[], b: number[], reach: number) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < reach, `${a} is not near ${b}`);
/** A bus that waits, goes 100 m east and turns north, given by its places in metres. */
const TURN: [number, number][] = [[0, 0], [0, 0], [50, 0], [80, 0], [100, 20], [100, 60], [100, 120]];
const bus = (places = TURN) => timed(movement("bus", degrees([0, 0]), [["zoo", 0, 0], ["main", 300, 300]], [["zoo", "main"]]), places.map(degrees));

test("a bus bends round a corner and stays on straight streets", () => {
  assert.deepEqual(bend([0, 0], [10, 0], [20, 0], [30, 0]), []);
  const corner = bend([50, 0], [80, 0], [100, 20], [100, 60]);
  assert.ok(corner.length > 3);
  for (const [x, y] of corner) assert.ok(x > 80 && x < 100.1 && y > -0.1 && y < 20);
  near(corner[3], [97, 3], 3);
});

test("a bus waits, moves by the estimated times and never runs backwards", () => {
  const buses = new Buses();
  buses.update(readRadar({ movements: [eastbound, bus()] }), NOON);
  const spot = (t: number) => metres(buses.at(NOON + t * 1000)[0].middle);
  near(spot(5), [0, 0], 0.1);
  let last = spot(10);
  for (let t = 10.5; t <= 35; t += 0.5) {
    const now = spot(t);
    assert.ok(Math.hypot(now[0] - last[0], now[1] - last[1]) < 6);
    last = now;
  }
  // The next answer says it is 20 m behind: it waits. Then it goes on
  const shown = spot(35);
  buses.update(readRadar({ movements: [bus([[70, 0], [90, 3], [100, 20], [100, 60], [100, 100]])] }), NOON + 35_000);
  near(spot(35.5), shown, 1.5);
  near(spot(75), [100, 100], 2);
  assert.equal(buses.at(NOON + 36_000 + FRESH).length, 0);
});

test("a waiting bus keeps facing the way it came, and is not turned without a reason", () => {
  const buses = new Buses();
  buses.update(readRadar({ movements: [bus([[0, 0], [0, 0]])] }), NOON);
  assert.equal(buses.at(NOON)[0].ends, null);
  buses.update(readRadar({ movements: [bus([[0, 0], [50, 0], [50, 0]])] }), NOON);
  buses.at(NOON);
  for (let t = 1; t <= 20; t++) buses.at(NOON + t * 1000);
  buses.update(readRadar({ movements: [bus([[50, 0], [50, 0]])] }), NOON + 20_000);
  const { back, front } = buses.at(NOON + 21_000)[0].ends!;
  assert.ok(metres(front)[0] - metres(back)[0] > 11);
});

test("buses in the tunnel under the park are not shown, those that cross above it are", () => {
  const show = (places: LonLat[]) => {
    const buses = new Buses();
    buses.update(readRadar({ movements: [timed(movement("bus", places[0], [], []), places)] }), NOON);
    return buses.at(NOON + 1000).length;
  };
  assert.equal(show([[13.37081, 52.51534], [13.37111, 52.51552], [13.3716, 52.51623]]), 0);
  assert.equal(show([[13.3725, 52.5162], [13.3705, 52.516]]), 1);
});

test("a route tells the place at a time", () => {
  const [{ steps }] = readRadar({ movements: [bus()] });
  const route = new Route(steps);
  assert.deepEqual(route.when(5000), { s: 0, standing: true });
  near(route.at(route.when(15_000).s), [25, 0], 0.1);
});
