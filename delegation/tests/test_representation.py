"""The same route can produce different outcomes for its original voters."""

import pytest

from delegation import QuestionResolution, add_delegation, create_category, resolve_question
from delegation.representation import BallotRecord, decision_weights

from .helpers import QUESTION, network_of, scores

DISTRICTS = {"a": "north", "b": "south", "c": "north"}
pytestmark = pytest.mark.parametrize("personal_proxy", [False, True], ids=["topic", "proxy"])


def cycle(record: BallotRecord, personal_proxy: bool) -> QuestionResolution:
    network = network_of(DISTRICTS)
    edges = {"a": "b", "b": "c", "c": "b"}
    if not personal_proxy:
        taxes = create_category("taxes")
        for voter, delegate in edges.items():
            network = add_delegation(network, voter, taxes, delegate)
    return resolve_question(
        network, QUESTION, DISTRICTS, scores(taxes=1.0), direct_voters=set(record.cast),
        proxies=edges if personal_proxy else None,
    )


@pytest.mark.parametrize(
    "ballots, expected",
    [
        ({"b": ["yes"]}, {"a": "b", "b": "b", "c": "b"}),
        ({"c": ["no"]}, {"a": "c", "b": "c", "c": "c"}),
        ({"b": ["yes"], "c": ["no"]}, {"a": "b", "b": "b", "c": "c"}),
    ],
)
def test_first_direct_ballot_counts_for_each_origin(
    personal_proxy: bool, ballots: dict[str, list[str]], expected: dict[str, str]
) -> None:
    record = BallotRecord(ballots, DISTRICTS, {"north": ["no"], "south": ["yes"]})
    route = cycle(record, personal_proxy)
    assert route.loops == ()
    votes = record.decisions(route)
    for origin, first in expected.items():
        assert votes[origin].person == first
        assert votes[origin].choice == ballots[first]
        assert votes[origin].how == ("voted" if first == origin else "delegated")
    assert sum(decision_weights(votes).values()) == len(DISTRICTS)


def test_voters_on_and_upstream_of_an_empty_loop_use_their_own_district(
    personal_proxy: bool,
) -> None:
    record = BallotRecord({}, DISTRICTS, {"north": ["yes"], "south": ["no"]})
    route = cycle(record, personal_proxy)
    assert route.loops == (("b", "c"),)
    assert route.resolver_of("a") == route.resolver_of("b") == "b"
    votes = record.decisions(route)
    assert votes["a"].choice == votes["c"].choice == ["yes"]
    assert votes["b"].choice == ["no"]
    assert decision_weights(votes) == {"north": 2, "south": 1}


def test_only_the_absent_representatives_district_lacks_a_ballot(
    personal_proxy: bool,
) -> None:
    record = BallotRecord({}, DISTRICTS, {"north": None, "south": ["yes"]})
    votes = record.decisions(cycle(record, personal_proxy))
    for voter in ("a", "c"):
        assert votes[voter].representative == "north"
        assert votes[voter].choice is None and not votes[voter].abstained
    assert votes["b"].choice == ["yes"]
    assert decision_weights(votes) == {"south": 1}


def test_missing_office_ballot_is_not_an_intentional_abstention(
    personal_proxy: bool,
) -> None:
    record = BallotRecord(
        {}, DISTRICTS, {"north": None, "south": ["yes"]}, frozenset({"b"})
    )
    votes = record.decisions(cycle(record, personal_proxy))
    assert votes["a"].representative == "north" and not votes["a"].abstained
    assert votes["b"].representative is None and votes["b"].abstained
    assert not decision_weights(votes)


def test_an_opt_out_still_forwards_other_peoples_votes_to_the_first_ballot(
    personal_proxy: bool,
) -> None:
    record = BallotRecord(
        {"c": ["no"]}, DISTRICTS, {"north": ["yes"], "south": ["yes"]},
        frozenset({"b"}),
    )
    votes = record.decisions(cycle(record, personal_proxy))
    assert votes["a"].how == "delegated" and votes["a"].choice == ["no"]
    assert votes["b"].choice is None
    assert votes["c"].how == "voted"
    assert decision_weights(votes) == {"c": 2}
