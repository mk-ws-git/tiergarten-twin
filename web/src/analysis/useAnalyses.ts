/** Everything the Analysis menu can put on the map: what is chosen, and its data once loaded. */
import { useMemo, useState } from "react";
import { useLoaded } from "../data/useLoaded.ts";
import { useAccess } from "./Access.tsx";
import { type BenefitView, loadBenefits } from "./benefits.ts";
import type { ClimateView, Spot } from "./climate.ts";
import { type DroughtView, loadDrought } from "./drought.ts";
import { useHabitats } from "./Habitats.tsx";
import { useKinds } from "./Kinds.tsx";
import { loadRain } from "./rain.ts";
import { type ResilienceView, loadResilience } from "./resilience.ts";
import { useRisk } from "./Risk.tsx";
import { useSince } from "./Since1953.tsx";

/** Most analyses lie flat on the ground or colour the tree dots of the flat map, so the 3D views (`solid`) leave them out. */
export function useAnalyses(solid: boolean) {
  const [climateChoice, setClimate] = useState<ClimateView>("off");
  const [hour, setHour] = useState(14);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [rainOn, setRain] = useState(false);
  const rain = useLoaded(loadRain, rainOn);
  const [droughtChoice, setDrought] = useState<DroughtView>("off");
  const drought = useLoaded(loadDrought, droughtChoice !== "off");
  const [resilienceChoice, setResilience] = useState<ResilienceView>("off");
  const resilience = useLoaded(loadResilience, resilienceChoice !== "off");
  const [benefitChoice, setBenefit] = useState<BenefitView>("off");
  const benefits = useLoaded(loadBenefits, benefitChoice !== "off");
  const access = useAccess();
  const habitats = useHabitats(solid);
  const kinds = useKinds(solid);
  const risk = useRisk(!solid);
  const since = useSince(!solid);

  const climateView = solid ? "off" : climateChoice;
  const walkingView = solid ? "off" : access.view;
  const droughtView = solid ? "off" : droughtChoice;
  const benefitView = solid ? "off" : benefitChoice;
  const linking = !solid && habitats.choice !== null;
  // Drought tolerance also colours the trees in 3D. Its hectares are flat, so there it shows the single trees instead
  const rated = useMemo(() => !resilience.data || resilienceChoice === "off" ? null
    : { stats: resilience.data, view: solid ? "trees" as const : resilienceChoice }, [resilience.data, resilienceChoice, solid]);

  const always = climateView !== "off" || walkingView !== "off" || droughtView !== "off" || benefitView !== "off" || linking;

  /** Analyses take turns, so that the colours stay readable. */
  function clear() {
    setClimate("off");
    setSpot(null);
    setRain(false);
    setDrought("off");
    setResilience("off");
    setBenefit("off");
    access.choose("off");
    habitats.choose(null);
    kinds.choose("off");
    risk.choose("off");
    since.choose("off");
  }

  return {
    climate: { view: climateView, choose: setClimate, hour, setHour, spot: climateView === "off" ? null : spot, setSpot },
    rain: { on: rainOn, stats: rain.data, failed: rain.failed, choose: setRain },
    drought: { view: droughtView, stats: drought.data, failed: drought.failed, choose: setDrought },
    resilience: { choice: resilienceChoice, stats: resilience.data, failed: resilience.failed, rated, choose: setResilience },
    benefits: { view: benefitView, data: benefits.data, failed: benefits.failed, choose: setBenefit },
    access: { ...access, view: walkingView, on: walkingView !== "off" },
    habitats: { ...habitats, on: linking },
    kinds, risk, since,
    /** One of them has its colours on the map. */
    shown: always || rated !== null || kinds.view !== null || risk.view !== null || since.view !== null,
    /** One of the flat map is chosen. Unlike `shown`, true before anything has loaded, because the map moves right away. */
    flat: always || risk.mode !== "off" || since.mode !== "off" || (!solid && (resilienceChoice === "areas" || kinds.mode !== "off")),
    /** The colours are on the tree dots. */
    dots: benefitView !== "off" || rated?.view === "trees" || kinds.view?.mode === "trees" || since.view !== null,
    failed: (droughtView !== "off" && drought.failed) || (resilienceChoice !== "off" && resilience.failed) || (benefitView !== "off" && benefits.failed)
      || (linking && habitats.failed) || (kinds.mode !== "off" && kinds.failed) || (risk.mode !== "off" && risk.failed) || (since.mode !== "off" && since.failed),
    clear,
  };
}
export type Analyses = ReturnType<typeof useAnalyses>;
