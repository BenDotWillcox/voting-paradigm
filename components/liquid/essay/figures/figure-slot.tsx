import * as React from "react";

import { PlannedFigure } from "@/components/liquid/essay/essay-figure";
import {
  AcrossCitiesFigure,
  ConcentrationFigure,
  RecordPromiseFigure,
} from "@/components/liquid/essay/figures/dial-figures";
import { CityLiveFigure, FollowVoteFigure, OneResidentFigure } from "@/components/liquid/essay/figures/city-figures";
import { RoutingFigure, ThresholdFigure } from "@/components/liquid/essay/figures/router-figures";
import { SweepsFigure } from "@/components/liquid/essay/figures/sweeps-figure";
import { TwoCostsFigure } from "@/components/liquid/essay/figures/two-costs";
import { GainsLossesFigure, WhoVotesFigure } from "@/components/liquid/essay/figures/model-figures";
import { OneOrManyFigure, TwoStepsFigure } from "@/components/liquid/essay/figures/proxy-figures";
import type { EssayFigureId } from "@/lib/liquid/essay/figures";
import { loadCity } from "@/lib/liquid/essay/city-data";
import { loadModel } from "@/lib/liquid/essay/model-data";
import { loadNumbers } from "@/lib/liquid/essay/numbers-data";
import { loadRouter } from "@/lib/liquid/essay/router-data";

/**
 * The figure a section file places by name. Built figures read the
 * published data here, on the server; the rest show their plan.
 */
export async function FigureSlot({ id, number }: { id: EssayFigureId; number: number }) {
  switch (id) {
    case "across-cities":
      return <AcrossCitiesFigure model={await loadModel()} number={number} />;
    case "record-promise":
      return <RecordPromiseFigure model={await loadModel()} number={number} />;
    case "concentration":
      return <ConcentrationFigure model={await loadModel()} number={number} />;
    case "gains-losses":
      return <GainsLossesFigure model={await loadModel()} number={number} />;
    case "two-steps":
      return <TwoStepsFigure model={await loadModel()} number={number} />;
    case "one-or-many":
      return <OneOrManyFigure model={await loadModel()} number={number} />;
    case "who-votes":
      return <WhoVotesFigure city={await loadCity()} number={number} />;
    case "one-resident":
      return <OneResidentFigure city={await loadCity()} numbers={await loadNumbers()} number={number} />;
    case "two-costs":
      return <TwoCostsFigure number={number} />;
    case "sweeps-explorer":
      return <SweepsFigure model={await loadModel()} number={number} />;
    case "city-live":
      return <CityLiveFigure city={await loadCity()} number={number} initialResident={(await loadNumbers()).city.featured.resident} />;
    case "follow-one-vote":
      return <FollowVoteFigure city={await loadCity()} number={number} />;
    case "routing-one":
      return <RoutingFigure router={await loadRouter()} number={number} />;
    case "threshold":
      return <ThresholdFigure router={await loadRouter()} number={number} />;
    default:
      return <PlannedFigure id={id} number={number} />;
  }
}
