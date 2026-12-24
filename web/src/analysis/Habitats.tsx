/** The parts of the interface that belong to habitat links: the choice, the bar on the map, the panel for a tap. */
import { useEffect, useMemo, useState } from "react";
import { fixed, number, t } from "../i18n/language.ts";
import type { SightingsFile } from "../sightings/sightings.ts";
import { GapSpecies, HabitatSpecies } from "../sightings/Wildlife.tsx";
import { Icon } from "../ui/icons.tsx";
import { InfoSheet } from "../ui/InfoSheet.tsx";
import { APART, GAP, HABITATS, type HabitatHit, type HabitatId, type HabitatView, LINK, LONGEST, type Network, loadHabitat, reachable } from "./habitats.ts";
import "./habitats.css";

const hectares = (m2: number) => (m2 < 1000 ? `${number.format(m2)} m²` : `${fixed(m2 / 1e4, m2 < 1e4 ? 2 : 1)}\u00a0ha`);

/** Everything the habitat tool remembers. `solid` is true in the 3D views, where the flat colours would lie under the trees. */
export function useHabitats(solid: boolean) {
  const [choice, setChoice] = useState<HabitatId | null>(null);
  const [reach, setReach] = useState(0);
  const [loaded, setLoaded] = useState<{ id: HabitatId; network: Network } | null>(null);
  const [failed, setFailed] = useState(false);
  const [hit, setHit] = useState<HabitatHit | null>(null);

  useEffect(() => {
    if (!choice) return;
    let current = true;
    setFailed(false);
    loadHabitat(choice).then((network) => { if (current) setLoaded({ id: choice, network }); }, (problem) => {
      console.error(problem);
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [choice]);

  const view = useMemo<HabitatView | null>(
    () => (choice && loaded?.id === choice && !solid ? { ...loaded, reached: reachable(loaded.network, reach), hit } : null),
    [choice, loaded, solid, reach, hit]);

  function choose(next: HabitatId | null) {
    setChoice(next);
    setHit(null);
    if (next) setReach(HABITATS[next].reach);
  }
  return { choice, choose, reach, setReach, view, failed, hit, setHit };
}
export type HabitatTool = ReturnType<typeof useHabitats>;

export function HabitatChoice({ tool, onChoose, onSpecies }: { tool: HabitatTool; onChoose: (id: HabitatId) => void; onSpecies: (file: SightingsFile, kind: number) => void }) {
  return (
    <fieldset>
      <legend>{t("Habitat on the map")}</legend>
      {(Object.entries(HABITATS) as [HabitatId, { label: string }][]).map(([id, { label }]) => (
        <label key={id} className="layer">
          <input type="radio" id={`habitat-${id}`} name="habitat" checked={tool.choice === id} onChange={() => onChoose(id)} />{t(label)}
        </label>
      ))}
      {tool.failed && <p className="note" role="alert">{t("The habitat map could not be loaded. Turn it off and choose it again to retry.")}</p>}
      {tool.choice && <HabitatSpecies id={tool.choice} view={tool.view} onPick={onSpecies} />}
      {tool.choice && <HabitatNotes id={tool.choice} />}
    </fieldset>
  );
}

const paper = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{t(text)}</a>;
const WHY: Record<HabitatId, () => React.ReactNode> = {
  woodland: () => <>{t("It starts at 46 m, the longest gap that goldcrests crossed in a {paper}. Chaffinches crossed 150 m.", { paper: paper("https://eprints.soton.ac.uk/39471", "Scottish experiment") })}</>,
  meadow: () => <>{t("It starts at 150 m, the most that a {paper} advises between flowers and nests of small wild bees.", { paper: paper("https://doi.org/10.3897/jhr.77.51182", "Munich study") })}</>,
  meadow_lawn: () => <>{t("It starts at 150 m, the most that a {paper} advises between flowers and nests of small wild bees. How many flowers a lawn has depends on mowing, which the map does not record.", { paper: paper("https://doi.org/10.3897/jhr.77.51182", "Munich study") })}</>,
  ponds: () => <>{t("It starts at 100 m, about as far as young newts were caught from their pond in a {paper}. Adults stayed within about 50 m. Main roads, the canal and the Spree count as barriers. Culverts and bridges are not in the data.", { paper: paper("https://www.zobodat.at/pdf/Rana_SH_4_0279-0293.pdf", "study in Lower Saxony") })}</>,
};

function HabitatNotes({ id }: { id: HabitatId }) {
  return (
    <>
      <p className="note"><strong>{t("Habitat types are mapped, connections are estimated from distance.")}</strong>{t(" Tree dots and vegetation areas are hidden meanwhile.")}</p>
      <details>
        <summary>{t("How far to trust it")}</summary>
        <p>{t("The distance is a choice, not a fact about the park. {why} Try others with the slider: a result that holds over many distances is a solid one.", { why: WHY[id]() })}</p>
        <p>{t("The lines are the shortest straight ones between edges. They do not follow hedges or avoid paths, visitors, light or dogs. Other routes may exist that are a little longer.")}</p>
        <p>{t("Source: Geoportal Berlin, {paper}. Most of the park was mapped on site between 2003 and 2013 and checked on aerial photos of 2023, 9% was mapped on site in 2025. Areas under about 1,000 m² are often left out. Main roads: OpenStreetMap.", { paper: paper("https://www.berlin.de/umweltatlas/biotope/biotoptypen/2024/methode/", "Biotoptypen 2024") })}</p>
      </details>
    </>
  );
}

export function HabitatBar({ tool, view, onSpecies, onClose }: { tool: HabitatTool; view: HabitatView; onSpecies: () => void; onClose: () => void }) {
  const { label, colour, reach: usual, onFoot } = HABITATS[view.id];
  const { groups, link } = view.reached;
  const total = groups.reduce((sum, g) => sum + g.m2, 0);
  const share = (100 * groups[0].m2) / total;
  const gaps = link.filter((l) => !l).length;
  return (
    <section className="climatebar float" aria-label={t("Habitat connections")}>
      <header>
        <h2>{view.id === "meadow_lawn" ? t("Meadow and species-rich lawn") : t(label)}</h2>
        <button id="close-habitats" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className="row habitat-reach">
        <label htmlFor="habitat-reach">{t("Can cross")}</label>
        <input type="range" id="habitat-reach" aria-valuetext={t("{reach} metres", { reach: tool.reach })} min={10} max={LONGEST} step={2} value={tool.reach}
          onChange={(e) => tool.setReach(Number(e.target.value))} />
        <output htmlFor="habitat-reach">{t("{n} m", { n: tool.reach })}</output>
      </div>
      <p className="habitat-result" role="status">{groups.length === 1
        ? <><b>{t("All connected.")}</b>{t(" Every patch can be reached.")}</>
        : <><b>{t("{length} separate groups.", { length: groups.length })}</b>{t(" The largest holds {which}% of the {total}.", { which: share > 99 && share < 100 ? t("over 99") : Math.round(share), total: hectares(total) })}</>}</p>
      <ul className="climate-key">
        <li><i className="area" style={{ background: colour }} />{t("Largest group")}</li>
        {groups.length > 1 && <li><i className="area" style={{ background: APART }} />{t("Cut off from it")}</li>}
        <li><i className="line" style={{ background: LINK }} />{t("Link")}</li>
        {gaps > 0 && <li><i className="line" style={{ background: GAP }} />{onFoot ? t("Gap or barrier") : t("Gap")}<b>{gaps}</b></li>}
      </ul>
      <p className="note">{t("Estimated from distance alone. Tap a line or patch for details. <button>Species seen here</button>{extra}", { button: (text) => <button id="habitat-to-species" className="link" onClick={onSpecies}>{text}</button>, extra: tool.reach !== usual && <> <button id="habitat-reset" className="link" onClick={() => tool.setReach(usual)}>{t("Back to {usual} m", { usual })}</button></> })}</p>
    </section>
  );
}

export function HabitatInfo({ view, hit, reach, onClose }: { view: HabitatView; hit: HabitatHit; reach: number; onClose: () => void }) {
  const { network, reached } = view;
  const group = (n: number) => reached.groups[reached.group[n]] as { m2: number; patches: number } | undefined;
  const size = (n: number) => { const g = group(n); return !g ? t("Outside the park") : g.patches === 1 ? t("{size}, 1 patch", { size: hectares(g.m2) }) : t("{size}, {patches} patches", { size: hectares(g.m2), patches: g.patches }); };
  let title: string, sub: string, rows: [string, string][], note: string;
  if (hit.kind === "line") {
    const { a, b, metres, blocked } = network.lines.features[hit.index].properties;
    const link = reached.link[hit.index];
    title = link ? "Link" : "Gap";
    sub = "Shortest line between two patches";
    rows = [["Distance", `${number.format(Math.round(metres))}\u00a0m`]];
    if (HABITATS[view.id].onFoot) rows.push(["Crosses a main road, river or canal", t(blocked ? "Yes" : "No")]);
    if (link) rows.push(["Group it belongs to", size(a)]);
    else rows.push(["Group on one side", size(a)], ["Group on the other side", size(b)]);
    note = link ? t("Within the {reach} m chosen on the slider.", { reach })
      : blocked ? t("Counted as a barrier at any distance. The data does not show whether a culvert or bridge leads across.")
        : t("Longer than the {reach} m chosen on the slider. A new patch of this habitat in between could join the groups.", { reach });
  } else {
    const patch = network.patches.features[hit.index].properties;
    title = "Habitat patch";
    sub = HABITATS[view.id].label === HABITATS.meadow_lawn.label ? "Meadow or species-rich lawn" : HABITATS[view.id].label;
    rows = [
      ["Area", patch.area_m2 === undefined ? t("Not recorded") : hectares(patch.area_m2)],
      ["Its group", size(hit.index)],
      [patch.mapped_parts > 1 ? "Main habitat type, in German" : "Habitat type, in German", `${patch.type} (${patch.code})`],
    ];
    note = `${t(patch.method)}. ${t("Berlin habitat map 2024.")}${patch.in_park ? "" : t(" Outside the park, shown because it can serve as a stepping stone.")}`;
  }
  return (
    <InfoSheet>
      <header>
        <h2>{t(title)}<span>{t(sub)}</span></h2>
        <button id="close-habitat-info" className="iconic" aria-label={t("Close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      <dl>{rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      {hit.kind === "line" && !reached.link[hit.index] && <GapSpecies view={view} index={hit.index} />}
      <p className="note">{note}</p>
    </InfoSheet>
  );
}
