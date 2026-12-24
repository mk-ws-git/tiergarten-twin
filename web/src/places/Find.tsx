/** The Find panel: one search for places, trees, sightings and tools, above the list of places. */
import { useEffect, useMemo, useState } from "react";
import { type KindStats, genusColour, loadKinds } from "../analysis/kinds.ts";
import { rank } from "../data/search.ts";
import { language, number, t } from "../i18n/language.ts";
import { treeName, treeNames } from "../i18n/names.ts";
import { ALL_TIME, type SightingsFile, loadSightings } from "../sightings/sightings.ts";
import { countKinds, namesOf } from "../sightings/speciesHistory.ts";
import { HitLine, HitList, type Line, seenLine } from "../ui/Hits.tsx";
import { PlacesPanel } from "../ui/panels.tsx";
import { type Named, loadNamed } from "./find.ts";
import type { PlacesFile } from "./placeFacts.ts";
import type { Place } from "./places.ts";

export interface Tool { id: string; title: string; about: string; words?: string; go: () => void }

const FEW = 4;
type Hit = Line & { key: string };

export function FindPanel({ chosen, walking, facts, tools, onPlace, onDraw, onNamed, onTree, onSeen }: {
  chosen: Place | null | undefined; walking: boolean; facts: PlacesFile | null; tools: Tool[];
  onPlace: (place: Place | null) => void; onDraw: () => void; onNamed: (found: Named) => void;
  /** A genus or species in the tree register. */
  onTree: (name: string) => void;
  /** A kind among the sightings. */
  onSeen: (file: SightingsFile, kind: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [named, setNamed] = useState<Named[] | null>(null);
  const [trees, setTrees] = useState<KindStats | null>(null);
  const [file, setFile] = useState<SightingsFile | null>(null);
  const [failed, setFailed] = useState(false);
  const typed = search.trim() !== "";

  useEffect(() => {
    if (!typed || (named && trees && file)) return;
    const miss = (problem: unknown) => { console.error(problem); setFailed(true); };
    loadNamed().then(setNamed, miss);
    if (!trees) loadKinds().then(setTrees, miss);
    loadSightings().then(setFile, miss);
    // Asked for once per search that starts, not for every letter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  const kinds = useMemo(() => (trees ? trees.genera.flatMap((g) => [
    { name: g.genus, de: undefined as string | undefined, trees: g.trees, genus: g.genus },
    ...g.species.map((s) => ({ name: s.species, de: s.de, trees: s.trees, genus: g.genus })),
  ]) : []), [trees]);
  const seen = useMemo(() => (file ? countKinds(file, ALL_TIME, false) : []), [file]);

  const groups: [string, Hit[]][] = !typed ? [] : [
    ["Places", rank(named ?? [], (n) => [n.place.label, ...n.also, n.english], search).map((n) => ({
      key: n.place.id, title: t(n.place.label), about: [t(n.what), ...n.also.filter((name) => name !== t(n.place.label)), language() === "en" && n.english].filter(Boolean).join(", "), go: () => onNamed(n) }))],
    ["Tools and maps", rank(tools, (tool) => [tool.title, t(tool.title), tool.about, t(tool.about), tool.words], search).map((tool) => ({ key: `tool-${tool.id}`, title: tool.title, about: tool.about, go: tool.go }))],
    ["Registered trees", rank(kinds, (k) => [...treeNames(k.name), k.name, k.de], search).map((k) => ({
      key: `tree-${k.name.replaceAll(" ", "-")}`, title: treeName(k.name), about: [k.name, language() === "en" && k.de].filter(Boolean).join(", "), dot: genusColour(k.genus), count: k.trees, go: () => onTree(k.name) }))],
    ["Plants and animals seen", rank(seen, ({ index }) => namesOf(file!, index), search).map(({ index, sightings }) => ({
      key: `seen-${index}`, ...seenLine(file!, index), count: sightings, go: () => onSeen(file!, index) }))],
  ];
  const ready = named && trees && file;
  const nothing = typed && groups.every(([, hits]) => !hits.length);

  return (
    <div className={typed ? "finder typed" : "finder"}>
      <input type="search" id="find" aria-label={t("Find a place, tree, animal or tool")} placeholder={t("Place, bridge, tree, animal…")} autoComplete="off" value={search} onChange={(e) => { setSearch(e.target.value); setFailed(false); }} />
      {!typed && <PlacesPanel chosen={chosen} walking={walking} facts={facts} onDraw={onDraw} onChoose={onPlace} />}
      {typed && failed && <p className="note" role="alert">{t("Some names could not be loaded. Clear the field and type again to retry.")}</p>}
      {typed && !ready && !failed && <p className="note" role="status">{t("Loading names…")}</p>}
      {ready && nothing && <p className="note" role="status">{t("Nothing found. Try the English, German or Latin name.")}</p>}
      {groups.filter(([, hits]) => hits.length).map(([title, hits]) => <Hits key={`${title} ${search}`} title={t(title)} hits={hits} />)}
    </div>
  );
}

function Hits({ title, hits }: { title: string; hits: Hit[] }) {
  const [all, setAll] = useState(false);
  return (
    <section>
      <h3>{t(title)}</h3>
      <HitList>
        {hits.slice(0, all ? undefined : FEW).map((hit) => <HitLine {...hit} key={hit.key} id={hit.key} />)}
      </HitList>
      {!all && hits.length > FEW && <button className="link more-hits" onClick={() => setAll(true)}>{t("Show all {length}", { length: number.format(hits.length) })}</button>}
    </section>
  );
}
