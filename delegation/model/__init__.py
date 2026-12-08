"""
Demo 5's model of a city: a fixed, versioned model shown with sensitivity
sweeps, not a hypothesis test. The model card is prompts/demo-5-model.md; the
build plan is prompts/demo-5-model-build.md.

The city is v1's (`delegation.comparison`, imported read-only and never
changed): the same residents, views, questions and turnout draws on the same
seeds. What is new here:

  city          the start (representative democracy with direct voting,
                whose ballots are the record), turnout per topic, who is
                willing to serve, trust margins
  estimates     what a candidate and a representative would have delivered,
                corrected for luck, and the rule of beating your
                representative
  perfect       the perfect-information choice, a benchmark for choosing by
                record
  routing       which topic a question is routed under for each person
  resolve       chains in which whoever votes keeps the decision, loops, and
                the two fallbacks
  arrangements  the five arrangements of the card, the benchmark, and
                arrangement 4's delegations with 5's fallback
  measures      the card's measures, and their summaries across cities
"""

from __future__ import annotations

from .arrangements import (
    ABSTENTION_FALLBACK,
    ARRANGEMENTS,
    DIRECT,
    FULL_TURNOUT,
    PERFECT_ABSTENTION_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    SWAPPED_FALLBACK,
    Result,
    direct,
    full_turnout,
    liquid,
    representative,
    representative_with_direct,
    run_arrangements,
    run_model,
)
from .city import OFFICE_RATE, City, build_city, topic_rates
from .estimates import (
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    FALLBACKS,
    BetaPrior,
    Choice,
    Corrected,
    DeliveredCounts,
    best_candidates,
    candidate_mask,
    choose,
    choose_by_record,
    corrected,
    delivered_counts,
    fit_prior,
)
from .measures import (
    BIN_LABELS,
    RECORD_BINS,
    ArrangementMeasures,
    Bundling,
    Calibration,
    Spread,
    Tally,
    Versus,
    difference,
    measure,
    measure_all,
    record_lengths,
    spread,
    values,
)
from .perfect import (
    PERFECT_QUESTIONS_PER_TOPIC,
    Agreement,
    choose_perfectly,
    expected_delivery,
    perfect_agreement,
    perfect_questions,
)
from .resolve import NOBODY, Resolution, next_hops, resolve
from .routing import KEEP_ROUTE, exact_routes

__all__ = [
    "ABSTENTION_FALLBACK",
    "ARRANGEMENTS",
    "Agreement",
    "ArrangementMeasures",
    "BIN_LABELS",
    "BetaPrior",
    "Bundling",
    "Calibration",
    "Choice",
    "City",
    "Corrected",
    "DIRECT",
    "DeliveredCounts",
    "FALLBACKS",
    "FALLBACK_ABSTENTION",
    "FALLBACK_REPRESENTATIVE",
    "FULL_TURNOUT",
    "KEEP_ROUTE",
    "NOBODY",
    "OFFICE_RATE",
    "PERFECT_ABSTENTION_FALLBACK",
    "PERFECT_QUESTIONS_PER_TOPIC",
    "PERFECT_REPRESENTATIVE_FALLBACK",
    "RECORD_BINS",
    "REPRESENTATIVE",
    "REPRESENTATIVE_FALLBACK",
    "REPRESENTATIVE_WITH_DIRECT",
    "Resolution",
    "Result",
    "SWAPPED_FALLBACK",
    "Spread",
    "Tally",
    "Versus",
    "best_candidates",
    "build_city",
    "candidate_mask",
    "choose",
    "choose_by_record",
    "choose_perfectly",
    "corrected",
    "delivered_counts",
    "difference",
    "direct",
    "exact_routes",
    "expected_delivery",
    "fit_prior",
    "full_turnout",
    "liquid",
    "measure",
    "measure_all",
    "next_hops",
    "perfect_agreement",
    "perfect_questions",
    "record_lengths",
    "representative",
    "representative_with_direct",
    "resolve",
    "run_arrangements",
    "run_model",
    "spread",
    "topic_rates",
    "values",
]
