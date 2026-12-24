import { type ReactNode, useEffect, useRef, useState } from "react";
import { t } from "../i18n/language.ts";
import type { Visit } from "../places/places.ts";
import type { Pose, ParkScene } from "../scene/scene.ts";
import { Icon, type IconName, Needle } from "../ui/icons.tsx";
import { KeyMap, ParkMap } from "./KeyMap.tsx";
import { direction, type Spot, type WalkWorld } from "./walk.ts";

const PACE = 3;        // metres per second, a brisk walk so that the park does not feel endless
const HURRY = 9;       // with Shift; the space bar doubles the pace
const TURN = 75;       // degrees per second
const PARK = "Großer Tiergarten";
const NAMES = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

type Move = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";
const KEYS: Record<string, Move> = {
  KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right",
  ArrowLeft: "turnLeft", ArrowRight: "turnRight", KeyQ: "turnLeft", KeyE: "turnRight",
};
const STEPS: [Move, IconName, string][] = [
  ["forward", "up", "Walk forward"], ["left", "left", "Step left"], ["back", "down", "Walk back"], ["right", "right", "Step right"],
];
const TURNS: [Move, IconName, string][] = [["turnLeft", "turnLeft", "Turn left"], ["turnRight", "turnRight", "Turn right"]];

const pointed = ({ spot: [x, y], heading }: { spot: Spot; heading: number }) => ({ x, y, heading });

interface Props {
  scene: ParkScene;
  world: WalkWorld;
  /** Where the map was looking when the walk began. */
  start: { at: [number, number]; heading: number };
  /** The last place chosen from the list. */
  visit: Visit | null;
  /** The button with date and time, which opens the slider. */
  clock: ReactNode;
  onPick: (x: number, y: number) => void;
  onLeave: () => void;
  /** Called at the end, so that the map can continue from here. */
  onEnd: (at: [number, number], heading: number) => void;
}

/** Keys, pointer and buttons for walking. The scene only gets the walker's position. */
export function Walk({ scene, world, start, visit, clock, onPick, onLeave, onEnd }: Props) {
  const pose = useRef<Pose | null>(null);
  const pressed = useRef(new Set<Move>());
  const fast = useRef(false);
  const double = useRef(false);
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [heading, setHeading] = useState(0);
  const [place, setPlace] = useState<string | null>(null);
  const named = useRef<Spot>([Infinity, 0]);   // where the place was last looked up
  const [at, setAt] = useState<Spot | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [help, setHelp] = useState(true);
  const facing = t(NAMES[Math.round(heading / 45) % 8]);
  const walked = useRef(0);   // seconds on the move since the help was opened
  const seen = useRef(visit);
  const end = useRef(onEnd);
  end.current = onEnd;
  const leave = useRef(onLeave);
  leave.current = onLeave;

  function show(next: Pose) {
    pose.current = next;
    scene.setPose(next);
    setHeading(Math.round(next.heading));
    setAt((last) => (last && Math.hypot(next.x - last[0], next.y - last[1]) < 0.7 ? last : [next.x, next.y]));
    if (Math.hypot(next.x - named.current[0], next.y - named.current[1]) > 3) {
      named.current = [next.x, next.y];
      setPlace(world.placeName(named.current, scene.landmarks));
    }
  }

  function goTo(from: [number, number], target?: [number, number]) {
    const { x, y } = scene.local(from);
    if (!target) return show({ ...pointed(world.viewpoint([x, y], start.heading)), tilt: 3 });
    const spot: Spot = world.blocked([x, y]) ? world.nearestPath([x, y]).spot : [x, y];
    const aim = scene.local(target);
    show({ x: spot[0], y: spot[1], heading: direction(spot, [aim.x, aim.y]), tilt: 3 });
  }

  function closeMap() {
    setMapOpen(false);
    surface.current?.focus();
  }

  useEffect(() => {
    goTo(start.at);
    surface.current?.focus();
    return () => {
      const last = pose.current!;
      scene.setPose(null);
      end.current(scene.lonLat([last.x, last.y]), last.heading);
    };
    // The start is read once: later map changes must not move the walker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, world]);

  useEffect(() => {
    if (visit === seen.current) return;   // chosen before the walk began
    seen.current = visit;
    if (visit?.place) goTo(visit.place.from, visit.place.target);
    surface.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit]);

  useEffect(() => {
    const typing = (event: KeyboardEvent) => event.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName);
    const down = (event: KeyboardEvent) => {
      if (event.code === "Escape") return leave.current();
      if (typing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      fast.current = event.shiftKey;
      // On a button the space bar still presses it, unless someone is walking
      if (event.code === "Space" && (pressed.current.size || !(event.target instanceof HTMLButtonElement))) {
        event.preventDefault();
        double.current = true;
        return;
      }
      const move = KEYS[event.code];
      if (!move) return;
      event.preventDefault();
      pressed.current.add(move);
    };
    const up = (event: KeyboardEvent) => {
      fast.current = event.shiftKey;
      if (event.code === "Space" && double.current) {
        event.preventDefault();
        double.current = false;
      }
      if (KEYS[event.code]) pressed.current.delete(KEYS[event.code]);
    };
    const stop = () => { pressed.current.clear(); double.current = false; };   // a key released in another window sends no event here
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const passed = Math.min(now - last, 100) / 1000;
      last = now;
      frame = requestAnimationFrame(tick);
      const on = (move: Move) => (pressed.current.has(move) ? 1 : 0);
      const ahead = on("forward") - on("back");
      const aside = on("right") - on("left");
      const turn = on("turnRight") - on("turnLeft");
      const now_ = pose.current;
      if (!now_ || !(ahead || aside || turn)) return;
      const heading = (now_.heading + turn * TURN * passed + 360) % 360;
      const angle = (heading * Math.PI) / 180;
      const length = ((fast.current ? HURRY : double.current ? 2 * PACE : PACE) * passed) / Math.max(1, Math.hypot(ahead, aside));
      const [x, y]: Spot = ahead || aside
        ? world.step([now_.x, now_.y], (Math.sin(angle) * ahead + Math.cos(angle) * aside) * length, (Math.cos(angle) * ahead - Math.sin(angle) * aside) * length)
        : [now_.x, now_.y];
      show({ x, y, heading, tilt: now_.tilt });
      if (ahead || aside) walked.current += passed;
      if (walked.current > 1.2) { walked.current = 0; setHelp(false); }
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", stop);
    };
  }, [scene, world]);

  const button = ([move, icon, label]: [Move, IconName, string]) => (
    <button key={move} className={move} aria-label={t(label)} title={t(label)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pressed.current.add(move); }}
      onPointerUp={() => pressed.current.delete(move)} onPointerCancel={() => pressed.current.delete(move)}
      onKeyDown={(e) => { if (e.key === "Enter" || (e.key === " " && !pressed.current.size)) { e.preventDefault(); pressed.current.add(move); } }}
      onKeyUp={() => pressed.current.delete(move)} onBlur={() => pressed.current.delete(move)}
      onContextMenu={(e) => e.preventDefault()}><Icon name={icon} /></button>
  );

  return (
    <>
      <div ref={surface} className="walk-surface" tabIndex={0} role="application" aria-label={t("Walking in the park, facing {facing}", { facing })}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, moved: 0 }; }}
        onPointerMove={(e) => {
          const [from, now] = [drag.current, pose.current];
          if (!from || !now) return;
          const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
          drag.current = { x: e.clientX, y: e.clientY, moved: from.moved + Math.abs(dx) + Math.abs(dy) };
          show({ ...now, heading: (now.heading - dx * 0.16 + 360) % 360, tilt: Math.min(80, Math.max(-60, now.tilt + dy * 0.16)) });
        }}
        onPointerUp={(e) => { if (drag.current && drag.current.moved < 6) onPick(e.clientX, e.clientY); drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }} />
      <div className="walkbar float">
        <Needle bearing={heading} />
        <p className="where"><b>{place ?? PARK}</b><span>{t("Facing {facing}", { facing })}</span></p>
        {clock}
        <button id="walk-help" className="quiet" aria-expanded={help} aria-label={t("How to walk")} title={t("How to walk")} onClick={() => { walked.current = 0; setHelp(!help); }}>?</button>
        <button id="leave-walk" className="quiet" onClick={onLeave}>{t("3D view")}</button>
      </div>
      <p className="walkhelp note float" data-open={help} aria-hidden={!help}>
        <span className="by-key"><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>{t(" to walk. Hold ")}<kbd>{t("Space")}</kbd>{t(" for double speed. Drag to look around. Click a tree for its record.")}</span>
        <span className="thumbs">{t("Walk with the left buttons, turn with the right ones. Drag to look around. Tap a tree for its record.")}</span>
      </p>
      <div className="walkpad">
        <div className="steps float">{STEPS.map(button)}</div>
        <div className="aside">
          {at && scene.chart && <KeyMap chart={scene.chart} at={at} heading={heading} place={place ?? PARK} onOpen={() => { setHelp(false); setMapOpen(true); }} />}
          <div className="turns float">{TURNS.map(button)}</div>
        </div>
      </div>
      {mapOpen && at && scene.chart && (
        <ParkMap chart={scene.chart} at={at} heading={heading} place={place ?? PARK} onClose={closeMap}
          onGo={(spot) => {
            const near = world.nearestPath(spot);
            const back = (near.heading + 180) % 360;
            const turned = world.sight(near.spot, back, 45) > world.sight(near.spot, near.heading, 45);
            show({ ...pointed({ ...near, heading: turned ? back : near.heading }), tilt: 3 });
            closeMap();
          }} />
      )}
    </>
  );
}
