/**
 * The bridges in the park and around it. The city's 3D model has each one as a solid block from the
 * water up to the deck. Here they get an open span, a deck that rises and falls, and railings.
 * Place, direction and deck height come from the city model, length and width from published figures,
 * OpenStreetMap or the aerial photo. docs/bridges.md lists which design was drawn from which source.
 *
 * The scene's ground is flat, while real banks lie above the water. So ramps lead up to every deck.
 */
import type { Spot } from "../walk/walk.ts";
import { eagleBridge, gerickeBridge, gothicBridge, hiroshimaBridge, lessingBridge, lionBridge, lutherBridge, moltkeBridge, stepBridge, tubeBridge } from "./bridgeDesigns.ts";
import { ASPHALT, BLUE_IRON, type Bridge, CLINKER, CONCRETE, EARTH, GRAVEL, GREEN_STEEL, GREY_STEEL, GREY_STONE, IRON, type Look, PLANKS, RED_BRICK, RED_SANDSTONE, RED_SANDSTONE_LIGHT, RENDER, RUST_RED, SANDSTONE, SETT, SIDE, type Size, TIMBER, WINE_RED, Works, YELLOW_BRICK, body, deckAt, railing } from "./bridgeParts.ts";

const brick: Look = { body: "arch", face: YELLOW_BRICK, trim: { colour: "#9a7255" }, deck: ASPHALT, way: ASPHALT, bank: EARTH, railing: "bars", iron: IRON, thick: 0.36 };
const slab: Look = { ...brick, body: "beam", face: CONCRETE, trim: CONCRETE, thick: 0.32 };
const timber: Look = { body: "beam", face: GREY_STONE, trim: TIMBER, deck: PLANKS, way: GRAVEL, bank: EARTH, railing: "timber", iron: TIMBER, thick: 0.4 };
const street: Look = { body: "beam", face: GREY_STONE, trim: CONCRETE, deck: ASPHALT, way: ASPHALT, bank: GREY_STONE, railing: "coarse", iron: IRON, thick: 0.6 };
const masonry: Look = { ...street, body: "arch", thick: 0.5 };

const CITY = "https://gdi.berlin.de/geonetwork/srv/ger/catalog.search#/metadata/75bfdf55-0fa7-3e47-87bb-4c8aa8a0a7c9";
const WIKI = "https://de.wikipedia.org/wiki/";
const LISTED = `${WIKI}Liste_der_Br%C3%BCcken_in_Berlin/`;

const DECK = "Deck height from the city's 3D model";
/** Said of every bridge whose looks no source describes. */
const USUAL = `${DECK}. No source found for its railing and sides, so they are a usual form for such a bridge`;
const SEEN = "drawn from photos";

/** Name, record in the city model, middle, direction of the way in degrees from east to north, length, width, deck height. */
type Row = [name: string, record: string | null, x: number, y: number, along: number, length: number, width: number, height: number, look: Look, basis?: string, source?: string, change?: Partial<Size>];

const osm = (way: string) => `https://www.openstreetmap.org/way/${way}`;

const ROWS: Row[] = [
  // Drawn after their real design
  ["Löwenbrücke", "DEBEATKB10000FmL", -566.9, -80.4, 153.8, 17.3, 2, 1, { ...slab, body: "none", face: RENDER, deck: PLANKS, way: SETT, railing: "none", extra: lionBridge },
    `Length and width as published, deck height from the city's 3D model, ${SEEN} of the bridge rebuilt in 2025`, `${WIKI}L%C3%B6wenbr%C3%BCcke_(Berlin)`],
  ["Adlerbrücke", "DEBEATKB10000FmE", 2, -331.7, -41, 11.55, 3.25, 1.1, { ...slab, deck: ASPHALT, way: GRAVEL, railing: "rings", iron: BLUE_IRON, trim: BLUE_IRON, face: GREY_STONE, thick: 0.24, extra: eagleBridge },
    `Length and width as published, deck height from the city's 3D model, ${SEEN}`, `${LISTED}A`, { end: 0.65 }],
  ["Stufenbrücke", null, 424, -103.8, 79, 10.7, 3.36, 1.35, { ...slab, body: "none", face: RED_BRICK, way: GRAVEL, railing: "lattice", iron: BLUE_IRON, extra: stepBridge },
    `Length and width as published, ${SEEN}. The deck height is estimated from them`, `${LISTED}S`, { end: 1.1 }],
  ["Reiterbrücke", "DEBEATKB10000FmC", 184.4, -29.4, 34, 13, 5.62, 1.7, { ...brick, face: CONCRETE, trim: CONCRETE, deck: SETT, way: GRAVEL, railing: "rings", iron: BLUE_IRON },
    `Length and width as published, deck height from the city's 3D model, ${SEEN}`, `${LISTED}R`, { end: 1.15 }],
  ["Gotische Brücke", "DEBEATKB10000Flw", -508.4, -302.4, 104.5, 6.4, 4.1, 1.5, { ...slab, body: "none", face: GREY_STONE, deck: PLANKS, way: GRAVEL, railing: "none", extra: gothicBridge },
    `${DECK}. It is known to be cast iron, but the pointed pattern is a guess from its name`, "https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09046318"],
  ["Rosa-Luxemburg-Steg", "DEBEATKB10000ezY", -745.3, -448, 51.9, 46, 3, 3.3, { ...slab, body: "none", face: GREY_STONE, deck: PLANKS, way: SETT, railing: "net", iron: GREEN_STEEL, extra: tubeBridge(3, 14.5), fenced: 14 },
    `Length and width from the city's 3D model, ${SEEN}. The deck height is estimated, because the banks below are paths`, `${WIKI}Lichtensteinbr%C3%BCcke`, { end: 2.5, ramp: 14 }],
  ["Lichtensteinbrücke", "DEBEATKB10000Flr", -736.2, -451.1, 52.2, 46, 5.2, 3.3, { ...slab, body: "none", face: GREY_STONE, deck: PLANKS, way: SETT, railing: "net", iron: GREEN_STEEL, extra: tubeBridge(5, 14.5), fenced: 14 },
    `Length and width from the city's 3D model, ${SEEN}. The deck height is estimated, because the banks below are paths`, `${WIKI}Lichtensteinbr%C3%BCcke`, { end: 2.5, ramp: 14 }],
  ["Gerickesteg", "DEBEATKB10000FmU", -240.8, 774.8, 36.2, 54, 5, 3.4, { ...street, body: "none", railing: "coarse", iron: GREY_STEEL, way: GREY_STONE, stairs: true, extra: gerickeBridge },
    `Span and width as published, ${SEEN}. The deck height is estimated`, `${WIKI}Gerickesteg`, { end: 3.3, ramp: 7 }],
  ["Lutherbrücke", "DEBEATKB10000Eeh", 68.1, 482.8, 77, 60, 25.9, 2.3, { ...masonry, face: CLINKER, trim: SANDSTONE, railing: "panels", iron: WINE_RED, openings: [17, 17, 17], pier: 2.6, extra: lutherBridge },
    `Length, width and arches as published, deck height from the city's 3D model, ${SEEN}`, `${WIKI}Lutherbr%C3%BCcke`],
  ["Moltkebrücke", "DEBEATKB10000F8K", 1025.2, 936.8, -43.8, 78, 26.7, 2.2, { ...masonry, face: RED_SANDSTONE, trim: RED_SANDSTONE_LIGHT, railing: "balusters", openings: [9, 16.6, 17.6, 16.6, 9], pier: 2.2, extra: moltkeBridge },
    `Length and width as published, deck height from the city's 3D model, ${SEEN}`, `${WIKI}Moltkebr%C3%BCcke`],
  ["Lessingbrücke", "DEBEATKB10000FGT", -787.5, 1075, 80.6, 78, 27, 2.1, { ...masonry, face: RED_SANDSTONE, trim: RED_SANDSTONE_LIGHT, openings: [12, 42, 12], pier: 2.2, extra: lessingBridge },
    `Deck height and width from the city's 3D model, ${SEEN}`, `${LISTED}L`],
  ["Hiroshimasteg", "DEBEATKB10000Fma", 218.9, -735.9, 74.9, 29, 2.6, 3, { ...slab, body: "none", face: GREY_STONE, deck: PLANKS, way: GRAVEL, railing: "bars", iron: RUST_RED, extra: hiroshimaBridge },
    `Length and width from the aerial photo, ${SEEN}. The deck height is estimated`, `${LISTED}H`, { end: 1.8, ramp: 9 }],
  ["Path bridge", "DEBEATKB1jS000LP", 820.3, 70.2, 149.5, 9, 5, 1.2, brick,
    `Deck height from the city's 3D model, ${SEEN}`, "https://commons.wikimedia.org/wiki/File:Footway_in_Berlin_on_2026-05-24.jpg"],
  ["Holzbrücke Bremer Weg West", "DEBEATKB10000Fmc", -640.8, 41.9, 44.5, 12.2, 4.36, 1.4, timber,
    `Span and width as published, deck height from the city's 3D model, ${SEEN}`, "https://www.berlin.de/sen/uvk/mobilitaet-und-verkehr/infrastruktur/brueckenbau/holzbruecke-bremer-weg-west/"],
  // Position and size are known, looks are not
  ["Holzbrücke Bremer Weg Ost", "DEBEATKBnP00000l", 819.7, 191.6, 7, 10.5, 4.2, 1.1, timber],
  ["Rosenbrücke", "DEBEATKB10000fLX", -115.8, -366.2, 43, 7, 2.8, 1, timber],
  ["Gelbe Brücke", "DEBEATKB10000FmI", 58.3, 75.6, 45.5, 13, 3.9, 1.8, slab],
  ["Großer-Weg-Brücke", "DEBEATKB10000Fls", 212.3, -160.8, 16, 8, 8, 1.2, { ...brick, way: GRAVEL, deck: GRAVEL }],
  ["Große-Sternallee-Brücke", "DEBEATKB10000Fm1", 195.7, -183.8, 142.5, 8, 8, 1.1, { ...brick, way: GRAVEL, deck: GRAVEL }],
  ["Queralleebrücke", "DEBEATKB10000FmW", 630.8, -248.7, 70.5, 9, 8, 1, brick],
  ["Nordwegbrücke", "DEBEATKB1d80000s", 677, 309.6, 19, 6.8, 4.2, 0.9, { ...slab, way: GRAVEL }],
  ["Bridge on Ahornsteig", "DEBEATKB10000Flt", 675, -302.6, 46, 11, 3.6, 1, slab],
  ["Luisenbrücke", "DEBEATKB10000FmD", 739.6, -254.8, 26, 11, 3.6, 1, slab],
  ["Path bridge", "DEBEATKB10000Flo", 53, -295.8, 167, 8, 4.4, 1.3, { ...brick, way: GRAVEL, deck: GRAVEL }],
  ["Path bridge", null, 672.2, -231, 126, 7, 2.6, 0.8, slab, undefined, osm("28582816")],
  ["Untere Schleusenbrücke", "DEBEATKB10000FmN", -1177.8, -110, 47.6, 12, 7.8, 1.5, slab, undefined, osm("22792499")],
  ["Südliche Freiarchenbrücke", "DEBEATKB10000FmK", -1203.2, -179.9, 67.4, 24, 4.4, 2, { ...slab, railing: "coarse" }],
  ["Footbridge at the Unterschleuse", "DEBEATKB1jS000YW", -1353.8, -126, 71.4, 21, 3, 2.3, { ...slab, railing: "coarse" }],
  // Brooks that run through pipes: broad paths with a railing on both sides
  ...([
    ["", -755, -313, 150, 4.6, 4, "22792474"], ["Fasanerieallee", -567, -241, 49, 4.4, 5, "121860165"], ["", -837, 149, 97, 6, 4, "34835487"],
    ["", -808, 125, 3, 9.6, 4.5, "688041815"], ["Bremer Weg", -31, 134, 7, 8.7, 5.5, "1012806593"], ["", -46, 192, 6, 9.6, 4, "123433775"],
    ["", -242, -351, 121, 3.9, 4.5, "119017299"], ["Kastanienallee", 471, 393, 34, 7.2, 10, "123434736"],
    ["Rüsternallee", 519, 359, 58, 7.2, 5.2, "123434729"], ["Buchenallee", 572, 339, 80, 7.1, 5, "123434728"], ["Ahornallee", 633, 332, 104, 7.2, 6.8, "123434735"],
    ["", 769, -188, 135, 6.1, 6, "28583259"],
  ] as [string, number, number, number, number, number, string][]).map(([name, x, y, along, length, width, way]): Row =>
    [name ? `Bridge on ${name}` : "Path bridge", null, x, y, along, length, width, 0.5, { ...brick, way: GRAVEL, deck: GRAVEL, thick: 0.2 },
      "Place and length from OpenStreetMap, width from the aerial photo. Height, railing and sides are a usual form, not recorded", osm(way), { end: 0.35, ramp: 4 }]),
  // Streets and paths over Spree and canal
  ["Charlottenburger Brücke", "DEBEATKB100007kG", -1562.4, 30.3, 7.2, 34, 70, 1.8, { ...street, railing: "parapet", trim: SANDSTONE, face: SANDSTONE }],
  ["Corneliusbrücke", "DEBEATKB10000FCL", -412.1, -654.8, 40, 28, 27, 1.9, { ...street, iron: GREEN_STEEL }],
  ["Herkulesbrücke", "DEBE3DZ41D1qkLPV", -146, -828, 89, 29, 40, 1.8, masonry],
  ["Bendlerbrücke", "DEBEATKB10000EvU", 559.6, -852.4, 74.2, 27, 19.4, 1.6, masonry],
  ["Potsdamer Brücke", "DEBEATKB10000FDj", 957.6, -828.4, 73.2, 26, 42, 1.5, street],
  ["George-C.-Marshall-Brücke", "DEBEATKB10000FNj", 1189.8, -949.8, 51.2, 29, 25.7, 2.1, { ...masonry, face: CONCRETE }, undefined, `${LISTED}G`],
  ["Moabiter Brücke", "DEBEATKB10000Ep7", -364.5, 941.8, 67.1, 61, 19.5, 2.2, { ...masonry, openings: [18, 18, 18], pier: 2.4 }],
  ["Hansabrücke", "DEBEATKB10000EyO", -1057.5, 727.2, -35.7, 57, 24.4, 2.3, { ...street, thick: 0.9 }],
  ["Wullenwebersteg", "DEBEATKB10000Fly", -1289.2, 467.5, -55.3, 56, 4.6, 2.5, street],
  ["Marschallbrücke", "DEBEATKB10000Ejq", 1796, 624.9, 94.9, 58, 19.6, 1.9, { ...street, openings: [18, 18, 18], pier: 1.6 }],
  ["Kronprinzenbrücke", "DEBEATKB10000EgC", 1504.3, 923.6, 28.5, 56, 23.4, 2.5, { ...street, openings: [13, 26, 13], pier: 1.6 }],
  ["Gustav-Heinemann-Brücke", "DEBEATKB10000Fm8", 1162.5, 1048.3, 88.9, 60, 4.6, 1.7, street],
  ["Marchbrücke", "DEBEATKB100007lO", -1972.2, 488.5, 53.8, 32, 21.8, 1.6, street],
];

/** Records of the city model that stand in for a second part of the same bridge. */
const ALSO: Record<string, string[]> = { Herkulesbrücke: ["DEBEATKB10000FFL"] };

function make([name, record, x, y, along, length, width, height, look, basis = USUAL, source = CITY, change = {}]: Row): Bridge {
  const end = change.end ?? Math.max(height * 0.72, height - 0.45);
  const size: Size = { length, width, middle: height, end, ramp: Math.max(4, end * 6), ...change };
  const fence = Math.min(look.fenced ?? length / 2, length / 2);
  return {
    name, at: [x, y], turn: along, height_m: height, basis, source, replaces: [...(record ? [record] : []), ...(ALSO[name] ?? [])], clear: 0, floodlit: false,
    size, look, facts: { length_m: length, width_m: width },
    obstacles: [-1, 1].map((side) => ({ x: 0, y: side * (width / 2 + 0.05), rx: fence, ry: 0.22 })),
    shape: (s) => {
      const w = new Works(s, size, look);
      body(w);
      railing(w);
      look.extra?.(w);
      w.finish();
    },
  };
}

export const BRIDGES: Bridge[] = ROWS.map(make);

/** The spot as metres along and across the bridge. */
function within({ at, turn }: Bridge, [x, y]: Spot): Spot {
  const [c, d] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return [(x - at[0]) * c + (y - at[1]) * d, (y - at[1]) * c - (x - at[0]) * d];
}

/** Height of the bridge or ramp at this spot, 0 on open ground. */
export function bridgeHeight(spot: Spot): number {
  let best = 0;
  for (const bridge of BRIDGES) {
    const { length, width, ramp } = bridge.size;
    if (Math.hypot(spot[0] - bridge.at[0], spot[1] - bridge.at[1]) > length / 2 + ramp + width) continue;
    const [u, v] = within(bridge, spot);
    const out = Math.max(0, Math.abs(v) - width / 2);
    if (out > 0 && (Math.abs(u) < length / 2 || bridge.look.stairs)) continue;
    best = Math.max(best, deckAt(bridge.size, u) - out / SIDE);
  }
  return best;
}

/** Is this spot below an open span? Ways drawn flat on the water would show there. */
export function underBridge(spot: Spot): boolean {
  return BRIDGES.some((bridge) => {
    const [u, v] = within(bridge, spot);
    return Math.abs(u) < bridge.size.length / 2 && Math.abs(v) < bridge.size.width / 2 + 1;
  });
}

/** Leaves out the stretches of a way that lie under an open span, to half a metre. */
export function besideBridges(line: Spot[]): Spot[][] {
  const pieces: Spot[][] = [];
  let open: Spot[] | null = null;
  for (let i = 1; i < line.length; i++) {
    const [[a, b], [c, d]] = [line[i - 1], line[i]];
    const at = (t: number): Spot => [a + (c - a) * t, b + (d - b) * t];
    const long = Math.hypot(c - a, d - b);
    const near = BRIDGES.some(({ at: [x, y], size }) => Math.hypot((a + c) / 2 - x, (b + d) / 2 - y) < (long + size.length) / 2 + size.width);
    const steps = near ? Math.ceil(long / 0.5) || 1 : 1;
    for (let k = 0; k < steps; k++) {
      if (near && underBridge(at((k + 0.5) / steps))) {
        if (open) open.push(at(k / steps));
        open = null;
      } else if (!open) pieces.push(open = [at(k / steps)]);
    }
    open?.push([c, d]);
  }
  return pieces.filter((piece) => piece.length > 1);
}

const STEP = 0.7;   // metres that a walker climbs at once

/** The height a walker stands on after a step, so that whoever walks below a bridge stays below it. */
export function standOn(before: number, from: Spot | null, to: Spot): number {
  const deck = bridgeHeight(to);
  const jumped = !from || Math.hypot(to[0] - from[0], to[1] - from[1]) > 5;
  return jumped || deck < before + STEP ? deck : 0;
}
