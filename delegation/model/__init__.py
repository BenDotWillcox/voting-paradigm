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
  routing       which topic a question is routed under for each person, and
                router errors
  resolve       chains in which whoever votes keeps the decision, loops, and
                the two fallbacks
  proxy         the personal proxy: one delegate for every topic, by record
                or with perfect information
  arrangements  the five arrangements of the card, the benchmark,
                arrangement 4's delegations with 5's fallback, and the
                ladder from representation to liquid democracy through the
                personal proxy
  measures      the card's measures, and their summaries across cities
  scenarios     the dial, the main run and the 20 declared sweep points
  ladder        the ladder's run: the personal proxy beside 3, 4 and the
                perfect-information choice, on the main run and the
                belief-structure sweep points
"""

from __future__ import annotations

from .arrangements import (
    ABSTENTION_FALLBACK,
    ARRANGEMENTS,
    DIRECT,
    FULL_TURNOUT,
    LADDER,
    PERFECT_ABSTENTION_FALLBACK,
    PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    PROXY_REPRESENTATIVE_FALLBACK,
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
    run_ladder,
    run_model,
)
from .city import OFFICE_RATE, City, build_city, topic_rates
from .estimates import (
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    FALLBACKS,
    JUDGED_BY_ALL_TOPICS,
    JUDGED_BY_TOPIC,
    BetaPrior,
    Choice,
    Corrected,
    DeliveredCounts,
    best_candidates,
    candidate_mask,
    choose,
    choose_by_record,
    corrected,
    corrected_two_level,
    delivered_counts,
    fit_prior,
    fit_strength,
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
from .proxy import (
    choose_proxy_by_record,
    choose_proxy_perfectly,
    corrected_pooled,
    pooled_counts,
    topic_weights,
)
from .resolve import NOBODY, Resolution, next_hops, resolve
from .routing import (
    KEEP_ROUTE,
    RANDOM,
    RELATED,
    Router,
    RouterError,
    exact_routes,
    router,
    topic_relatedness,
)
from .scenarios import (
    DIAL,
    EVERYONE,
    MAIN_POINT,
    POINTS,
    SWEEPS,
    ModelPoint,
    baseline_of,
    level_label,
    point,
)

__all__ = [
    "ABSTENTION_FALLBACK",
    "Agreement",
    "ArrangementMeasures",
    "ARRANGEMENTS",
    "baseline_of",
    "best_candidates",
    "BetaPrior",
    "BIN_LABELS",
    "build_city",
    "Bundling",
    "Calibration",
    "candidate_mask",
    "Choice",
    "choose",
    "choose_by_record",
    "choose_perfectly",
    "choose_proxy_by_record",
    "choose_proxy_perfectly",
    "City",
    "Corrected",
    "corrected",
    "corrected_two_level",
    "corrected_pooled",
    "delivered_counts",
    "DeliveredCounts",
    "DIAL",
    "difference",
    "DIRECT",
    "direct",
    "EVERYONE",
    "exact_routes",
    "expected_delivery",
    "FALLBACK_ABSTENTION",
    "FALLBACK_REPRESENTATIVE",
    "FALLBACKS",
    "fit_prior",
    "fit_strength",
    "FULL_TURNOUT",
    "full_turnout",
    "JUDGED_BY_ALL_TOPICS",
    "JUDGED_BY_TOPIC",
    "KEEP_ROUTE",
    "LADDER",
    "level_label",
    "liquid",
    "MAIN_POINT",
    "measure",
    "measure_all",
    "ModelPoint",
    "next_hops",
    "NOBODY",
    "OFFICE_RATE",
    "PERFECT_ABSTENTION_FALLBACK",
    "perfect_agreement",
    "perfect_questions",
    "PERFECT_QUESTIONS_PER_TOPIC",
    "PERFECT_PROXY_REPRESENTATIVE_FALLBACK",
    "PERFECT_REPRESENTATIVE_FALLBACK",
    "point",
    "PROXY_REPRESENTATIVE_FALLBACK",
    "POINTS",
    "pooled_counts",
    "RANDOM",
    "RECORD_BINS",
    "record_lengths",
    "RELATED",
    "REPRESENTATIVE",
    "representative",
    "REPRESENTATIVE_FALLBACK",
    "REPRESENTATIVE_WITH_DIRECT",
    "representative_with_direct",
    "Resolution",
    "resolve",
    "Result",
    "Router",
    "router",
    "RouterError",
    "run_arrangements",
    "run_ladder",
    "run_model",
    "Spread",
    "spread",
    "SWAPPED_FALLBACK",
    "SWEEPS",
    "Tally",
    "topic_rates",
    "topic_relatedness",
    "topic_weights",
    "values",
    "Versus",
]
