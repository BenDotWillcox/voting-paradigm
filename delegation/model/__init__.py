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
  routing       which topic a question is routed under for each person
  resolve       chains in which whoever votes keeps the decision, loops, and
                the two fallbacks
  arrangements  the five arrangements of the card
"""

from __future__ import annotations

from .arrangements import (
    ABSTENTION_FALLBACK,
    ARRANGEMENTS,
    DIRECT,
    FULL_TURNOUT,
    REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    Result,
    direct,
    full_turnout,
    liquid,
    representative,
    representative_with_direct,
    run_arrangements,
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
    candidate_mask,
    choose,
    choose_by_record,
    corrected,
    delivered_counts,
    fit_prior,
)
from .resolve import NOBODY, Resolution, next_hops, resolve
from .routing import KEEP_ROUTE, exact_routes

__all__ = [
    "ABSTENTION_FALLBACK",
    "ARRANGEMENTS",
    "BetaPrior",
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
    "REPRESENTATIVE",
    "REPRESENTATIVE_FALLBACK",
    "REPRESENTATIVE_WITH_DIRECT",
    "Resolution",
    "Result",
    "build_city",
    "candidate_mask",
    "choose",
    "choose_by_record",
    "corrected",
    "delivered_counts",
    "direct",
    "exact_routes",
    "fit_prior",
    "full_turnout",
    "liquid",
    "next_hops",
    "representative",
    "representative_with_direct",
    "resolve",
    "run_arrangements",
    "topic_rates",
]
