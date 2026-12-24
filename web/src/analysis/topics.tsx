/** The topics of the Analysis panel, in order. A new analysis gets its state in useAnalyses.ts, its bar in AnalysisBars.tsx and an entry here. */
import type { Meta } from "../data/data.ts";
import type { SightingsFile } from "../sightings/sightings.ts";
import type { AccessView } from "./access.ts";
import { AccessChoice } from "./Access.tsx";
import type { Topic } from "./Analysis.tsx";
import { BenefitsChoice } from "./BenefitPanels.tsx";
import type { BenefitView } from "./benefits.ts";
import type { ClimateView } from "./climate.ts";
import type { DroughtView } from "./drought.ts";
import { DroughtChoice } from "./Drought.tsx";
import type { HabitatId } from "./habitats.ts";
import { HabitatChoice } from "./Habitats.tsx";
import type { KindsMode, Pick } from "./kinds.ts";
import { KindsChoice } from "./Kinds.tsx";
import { RainChoice } from "./Rain.tsx";
import type { ResilienceView } from "./resilience.ts";
import { ResilienceChoice } from "./Resilience.tsx";
import type { RiskMode } from "./risk.ts";
import { RiskChoice } from "./Risk.tsx";
import { ClimateChoice } from "./ShadeHeat.tsx";
import type { SinceMode } from "./since1953.ts";
import { SinceChoice } from "./Since1953.tsx";
import type { Analyses } from "./useAnalyses.ts";

/** What the panels call to put an analysis on the map. */
export interface Choose {
  climate: (view: ClimateView) => void; rain: () => void; drought: (view: DroughtView) => void; kinds: (mode: KindsMode, pick?: Pick) => void;
  resilience: (view: ResilienceView) => void; risk: (mode: RiskMode) => void; since: (mode: SinceMode) => void; benefits: (view: BenefitView) => void;
  habitats: (id: HabitatId) => void; access: (view: AccessView) => void;
}

/** Other words that lead to an analysis in the search. */
export const ANALYSIS_WORDS: Record<string, string> = {
  climate: "sun temperature hot cool Schatten Hitze", rain: "water puddles flood Regen Wasser", drought: "NDVI vegetation Trockenheit Sommer",
  kinds: "species Baumarten", trees: "resilience climate change Trockenheit Bäume",
  risk: "tree loss shade priority Risiko Schatten Baumverlust", since: "history 1953 Luftbild aerial photo planting Nachkriegszeit", benefits: "CO2 Kohlenstoff Kühlung",
  habitats: "connections birds insects corridors Biotope Lebensraum", access: "wheelchair benches Bänke Wege barrierefrei",
};

export function analysisTopics({ climate, rain, drought, resilience, benefits, access, habitats, kinds, risk, since }: Analyses, choose: Choose, stats: Meta["stats"],
  onSpecies: (file: SightingsFile, kind: number) => void): Topic[] {
  return [
    { id: "climate", title: "Shade and summer heat", about: "Shade by the hour, sun, surface heat", on: climate.view !== "off",
      choice: <ClimateChoice stats={stats.climate} view={climate.view} onView={choose.climate} /> },
    { id: "rain", title: "Rain", about: "Where water would collect", on: rain.on,
      choice: <RainChoice stats={rain.stats} on={rain.on} failed={rain.failed} onToggle={choose.rain} /> },
    { id: "drought", title: "Dry and wet summers", about: "Greenness by satellite, year by year", on: drought.view !== "off",
      choice: <DroughtChoice stats={drought.stats} view={drought.view} failed={drought.failed} onView={choose.drought} /> },
    { id: "kinds", title: "Kinds of trees", about: "Which species grow, and where", on: kinds.mode !== "off",
      choice: <KindsChoice tool={kinds} onChoose={choose.kinds} /> },
    { id: "trees", title: "Trees and drought", about: "How well the species cope with it", on: resilience.choice !== "off",
      choice: <ResilienceChoice stats={resilience.stats} view={resilience.rated?.view ?? resilience.choice} onView={choose.resilience} failed={resilience.failed} /> },
    { id: "risk", title: "Trees at risk", about: "Where losses would matter most", on: risk.mode !== "off",
      choice: <RiskChoice tool={risk} onChoose={choose.risk} /> },
    { id: "since", title: "Then and now", about: "Today's trees on open ground of 1953", on: since.mode !== "off",
      choice: <SinceChoice tool={since} onChoose={choose.since} /> },
    { id: "benefits", title: "Carbon and cooling", about: "What the trees store and evaporate", on: benefits.view !== "off",
      choice: <BenefitsChoice view={benefits.view} onView={choose.benefits} data={benefits.data} failed={benefits.failed} /> },
    { id: "habitats", title: "Wildlife and habitats", about: "Species in woods, meadows and ponds, and the gaps", on: habitats.on,
      choice: <HabitatChoice tool={habitats} onChoose={choose.habitats} onSpecies={onSpecies} /> },
    { id: "access", title: "Walking and resting", about: "Times, gentle ways, shaded benches", on: access.on,
      choice: <AccessChoice access={{ ...access, choose: choose.access }} view={access.view} /> },
  ];
}
