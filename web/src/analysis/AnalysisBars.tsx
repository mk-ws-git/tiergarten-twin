/** The bar on the map for the analysis that is on, with its key and its controls. */
import type { Meta } from "../data/data.ts";
import { t } from "../i18n/language.ts";
import { AccessBar } from "./Access.tsx";
import { BenefitsBar } from "./BenefitPanels.tsx";
import { DroughtBar } from "./Drought.tsx";
import { HabitatBar } from "./Habitats.tsx";
import { KindsBar } from "./Kinds.tsx";
import { ResilienceBar } from "./Resilience.tsx";
import { RiskBar } from "./Risk.tsx";
import { ClimateBar } from "./ShadeHeat.tsx";
import { SinceBar } from "./Since1953.tsx";
import type { Choose } from "./topics.tsx";
import type { Analyses } from "./useAnalyses.ts";

export function AnalysisBars({ analyses, choose, stats, onFindings, onClose, on3d }: {
  analyses: Analyses; choose: Choose; stats: Meta["stats"];
  /** Opens the panel at a topic. `control` is the first one in it. */
  onFindings: (topic: string, control: string) => void;
  onClose: () => void;
  /** Shows the shade of the chosen hour in 3D. */
  on3d: () => void;
}) {
  const { climate, drought, resilience: { rated }, benefits, access, habitats, kinds, risk, since, failed } = analyses;
  return (
    <>
      {climate.view !== "off" && <ClimateBar stats={stats.climate} view={climate.view} hour={climate.hour} onHour={climate.setHour} onClose={onClose} on3d={on3d} />}
      {access.on && <AccessBar access={access} />}
      {drought.view !== "off" && drought.stats && <DroughtBar stats={drought.stats} view={drought.view} onView={choose.drought} />}
      {rated && <ResilienceBar stats={rated.stats} view={rated.view} onFindings={() => onFindings("trees", "resilience")} onClose={onClose} />}
      {kinds.view && <KindsBar view={kinds.view} onChoose={choose.kinds} onFindings={() => onFindings("kinds", "kinds")} />}
      {risk.view && <RiskBar view={risk.view} onChoose={choose.risk} onFindings={() => onFindings("risk", "risk")} />}
      {since.view && <SinceBar view={since.view} onChoose={choose.since} onFindings={() => onFindings("since", "since")} />}
      {benefits.view !== "off" && benefits.data && <BenefitsBar data={benefits.data} view={benefits.view} onClose={onClose} />}
      {habitats.view && <HabitatBar tool={habitats} view={habitats.view} onSpecies={() => onFindings("habitats", "habitat-species")} onClose={onClose} />}
      {failed && <p className="map-error" role="alert">{t("This analysis could not be loaded. Turn it off under \"Analysis\" and choose it again to retry.")}</p>}
    </>
  );
}
