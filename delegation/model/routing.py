"""
Which topic a scored question is routed under, for each person.

In the main run filing is exact: every question is filed under its own
topic, for everyone (the fixed-list design of the model card). A route is a
topic index, or KEEP_ROUTE when the question stays with the person's
representative whatever they delegated (a false keep, in the router-error
sweep).

Each person's route applies to their own vote and to every vote that passes
through them, as in the account app, where each holder applies their own
delegations.
"""

from __future__ import annotations

from typing import Final

import numpy as np

from ..comparison.population import IntArray
from .city import City

KEEP_ROUTE: Final = -1


def exact_routes(city: City) -> IntArray:
    """[person, scored question]: every question under its own topic."""
    return np.asarray(
        np.broadcast_to(city.topic_of[None, :], city.sincere.shape).copy(), dtype=np.int64
    )
