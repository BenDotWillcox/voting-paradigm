"""
HTTP-layer tests for the liquid democracy routes.

Every test runs with the live decision model switched off and with judgments
for viewer-written categories recorded to a temporary folder, so nothing
here touches the network, needs an API key, or writes into the repo's cache.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterator, Mapping, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from threading import Event
from typing import Any, get_args

import pytest
from fastapi.testclient import TestClient

from api.main import app
from api.schemas.delegation import JudgmentsRequest, KeptLiteral, OutcomeLiteral, PresetLiteral
from api.services import delegation as service
from delegation.presets import PRESETS
from delegation.simulate import Simulation, cast_day
from delegation import (
    Category,
    CategoryId,
    JudgmentStore,
    JudgmentUnavailable,
    KeepReason,
    NestingStore,
    Question,
    RouteOutcome,
    SourceAnswer,
    create_category,
)

SCENARIO_URL = "/api/delegation/scenario"
VALIDATE_URL = "/api/delegation/delegations/validate"
JUDGMENTS_URL = "/api/delegation/judgments"
HISTORY_URL = "/api/delegation/category-history"
RESOLVE_URL = "/api/delegation/resolve"
PEOPLE_URL = "/api/delegation/people"
CITY_URL = "/api/delegation/city"
TRACE_URL = "/api/delegation/trace"
BACKTEST_URL = "/api/delegation/backtest"
RECOMMEND_URL = "/api/delegation/recommendations"
SCORECARD_URL = "/api/delegation/scorecard"

VIEWER = "you"
# Open ballot papers, and two that have closed
GENERAL = "city-general-3"
SPECIAL = "district-2-special-2"
ADVISORY = "city-advisory-2"
CLOSED_GENERAL = "city-general-2"
CLOSED_BUDGET = "city-budget"
OPEN_QUESTIONS = 21
# People in the seeded scenario population (see delegation.scenario).
KEEPER = "d1-002"  # keeps every decision
OTHER_KEEPER = "d1-005"
HANDS_TRANSPORT_TO_VIEWER = "d2-019"  # a District 2 resident
TAXES = "all things taxes"
ENVIRONMENT = "the environment and conservation"
FROGS = "the well-being of tree frogs in the Amazon"
TRANSPORT = "transportation and roads"
BIKE_LANES = "bike lanes and cycling safety"
WRITTEN = "protecting urban wildlife"


class ScriptedSource:
    """Stands in for hosted Jev: answers from tables and counts its calls."""

    model = "jev-1.14.0"

    def __init__(
        self,
        questions: Mapping[str, float],
        default: float = 0.05,
        inside: Mapping[tuple[str, str], float] | None = None,
        fail: bool = False,
    ) -> None:
        self.questions = questions
        self.default = default
        self.inside = dict(inside or {})
        self.fail = fail
        self.judge_calls = 0
        self.nesting_calls = 0

    def judge(
        self, question: Question, categories: Sequence[Category]
    ) -> Mapping[CategoryId, SourceAnswer]:
        self.judge_calls += 1
        if self.fail:
            raise JudgmentUnavailable("HTTP 529")
        score = self.questions.get(question.id, self.default)
        return {category.id: SourceAnswer(score, self.model) for category in categories}

    def judge_nesting(
        self, pairs: Sequence[tuple[Category, Category]]
    ) -> Mapping[tuple[CategoryId, CategoryId], SourceAnswer]:
        self.nesting_calls += 1
        return {
            (narrow.id, broad.id): SourceAnswer(
                self.inside.get((narrow.text, broad.text), 0.05), self.model
            )
            for narrow, broad in pairs
        }


@pytest.fixture()
def stores(tmp_path: Path) -> service.RuntimeStores:
    return service.RuntimeStores(
        judgments=JudgmentStore(tmp_path / "judgments.jsonl"),
        nesting=NestingStore(tmp_path / "nesting.jsonl"),
    )


@pytest.fixture()
def client(stores: service.RuntimeStores) -> Iterator[TestClient]:
    app.dependency_overrides[service.default_stores] = lambda: stores
    app.dependency_overrides[service.default_source] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


def use_source(source: ScriptedSource | None) -> None:
    app.dependency_overrides[service.default_source] = lambda: source


def postpone_vote(monkeypatch: pytest.MonkeyPatch, voter: str) -> None:
    """Move one person's open ballots to tomorrow, leaving turnout unchanged."""

    def day(
        simulation: Simulation, person: str, paper_id: str, opens: int, closes: int
    ) -> int:
        if person == voter:
            return 1
        return cast_day(simulation, person, paper_id, opens, closes)

    monkeypatch.setattr(service, "cast_day", day)


def delegations(*pairs: tuple[str, str]) -> list[dict[str, str]]:
    return [
        {"category": category, "delegate": delegate} for category, delegate in pairs
    ]


def resolve(client: TestClient, paper: str = GENERAL, **body: Any) -> dict[str, Any]:
    response = client.post(RESOLVE_URL, json={"ballot_paper": paper, **body})
    assert response.status_code == 200, response.text
    result: dict[str, Any] = response.json()
    return result


def question(result: dict[str, Any], question_id: str) -> dict[str, Any]:
    found: dict[str, Any] = next(
        q for q in result["questions"] if q["question_id"] == question_id
    )
    return found


class TestScenario:
    def test_network_papers_and_pool(self, client: TestClient) -> None:
        body = client.get(SCENARIO_URL).json()

        assert body["viewer"] == VIEWER
        representative = body["viewer_representative"]
        assert representative in {person["id"] for person in body["persons"]}
        assert representative == post(client, RECOMMEND_URL, category=None)["elected"]
        assert body["model"] == "jev-1.14.0"
        assert body["threshold"] == 0.7
        assert len(body["persons"]) == 261
        assert [j["id"] for j in body["jurisdictions"]] == [
            "city",
            "district-1",
            "district-2",
            "district-3",
        ]
        papers = body["ballot_papers"]
        assert len(papers) == 12
        assert sum(len(p["questions"]) for p in papers) == 68
        assert [p["closes_in_days"] for p in papers] == sorted(
            p["closes_in_days"] for p in papers
        )
        assert [
            (p["id"], p["eligible_voters"], len(p["questions"]))
            for p in papers
            if p["status"] == "open"
        ] == [
            (SPECIAL, 80, 2),
            (GENERAL, 241, 14),
            ("district-1-special-3", 81, 2),
            (ADVISORY, 241, 3),
        ]
        assert all((p["status"] == "open") == (p["closes_in_days"] > 0) for p in papers)
        assert len(body["categories"]) == 50
        assert all(category["in_pool"] for category in body["categories"])

    def test_viewer_is_a_resident_whose_account_starts_with_delegations(
        self, client: TestClient
    ) -> None:
        body = client.get(SCENARIO_URL).json()
        viewer = next(p for p in body["persons"] if p["id"] == VIEWER)
        assert (viewer["name"], viewer["username"]) == ("You", "you")
        assert viewer["home"] == "district-1"
        assert viewer["residences"] == ["city", "district-1"]
        assert viewer["behaviour"] is None
        # The simulated network holds none; the account's starting ones are separate.
        assert not [d for d in body["delegations"] if d["delegator"] == VIEWER]
        starting = body["viewer_delegations"]
        assert len(starting) == 8
        assert len({d["category"] for d in starting}) == 8
        people = {p["id"] for p in body["persons"]}
        assert all(d["delegate"] in people for d in starting)

    def test_the_starting_account_passes_the_creation_checks(
        self, client: TestClient
    ) -> None:
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        resolve(client, viewer_delegations=starting)

    def test_first_measure_has_a_direct_delegate_vote_and_comparable_record(
        self, client: TestClient
    ) -> None:
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        delegate = next(d["delegate"] for d in starting if d["category"] == TAXES)
        receipt = question(resolve(client, viewer_delegations=starting), "q01")["receipt"]
        assert receipt["chain"] == [VIEWER, delegate]
        assert receipt["kept_because"] == "direct_vote"
        assert receipt["choice"] == ["yes"]

        body = post(client, RECOMMEND_URL, category=TAXES, person=delegate)
        match = body["chosen"]
        assert match is not None and match["cast"] > match["votes"] / 2
        assert 0 < match["agreed"] < match["cast"]

    def test_people_in_every_district_delegate_to_the_viewer(
        self, client: TestClient
    ) -> None:
        body = client.get(SCENARIO_URL).json()
        delegators = {
            d["delegator"][:2] for d in body["delegations"] if d["delegate"] == VIEWER
        }
        assert delegators == {"d1", "d2", "d3"}

    def test_nesting_is_reported_on_the_narrow_category(
        self, client: TestClient
    ) -> None:
        body = client.get(SCENARIO_URL).json()
        by_text = {category["text"]: category for category in body["categories"]}
        assert by_text[ENVIRONMENT]["id"] in by_text[FROGS]["inside"]
        # Also inside the broader wordings other people use
        assert by_text["the environment"]["id"] in by_text[FROGS]["inside"]
        assert by_text[ENVIRONMENT]["inside"] == [by_text["the environment"]["id"]]
        assert by_text[TAXES]["inside"] == []

    def test_wordings_of_the_same_thing_point_at_each_other(
        self, client: TestClient
    ) -> None:
        body = client.get(SCENARIO_URL).json()
        by_id = {category["id"]: category for category in body["categories"]}
        by_text = {category["text"]: category for category in body["categories"]}
        same = {by_id[other]["text"] for other in by_text[TAXES]["same_as"]}
        assert same == {"taxes", "anything to do with taxes"}
        for category in body["categories"]:
            for other in category["same_as"]:
                assert category["id"] in by_id[other]["same_as"]
                assert other not in category["inside"]
        # Narrower, so nested rather than the same thing
        assert by_text["tax policy"]["same_as"] == []
        assert by_text[TAXES]["id"] in by_text["tax policy"]["inside"]
        assert by_text[FROGS]["same_as"] == []
        # People really do write the other wordings
        held = {d["category"] for d in body["delegations"]}
        assert by_text["taxes"]["id"] in held

    def test_a_written_category_is_the_same_as_nothing(self, client: TestClient) -> None:
        body = client.post(
            VALIDATE_URL, json={"proposed": {"category": WRITTEN, "delegate": KEEPER}}
        ).json()
        assert body["category"]["same_as"] == []

    def test_names_usernames_and_homes(self, client: TestClient) -> None:
        body = client.get(SCENARIO_URL).json()
        by_id = {person["id"]: person for person in body["persons"]}
        usernames = [person["username"] for person in body["persons"]]
        assert len(set(usernames)) == len(usernames)
        assert all(
            " " in person["name"]
            for person in body["persons"]
            if person["id"] != VIEWER
        )
        assert by_id["d2-022"]["home"] == "district-2"
        assert by_id["out-03"]["home"] is None
        assert by_id["out-03"]["residences"] == []
        assert "well_known_for" not in by_id["d2-022"]
        assert by_id["out-03"]["behaviour"] == "keeps every decision"

    def test_the_history_summary_matches_the_city(self, client: TestClient) -> None:
        body = client.get(SCENARIO_URL).json()
        history = body["history"]
        assert history["questions"] == 260 and history["papers"] > 16
        assert history["first_closed_day"] < history["switch_day"] < 0
        assert history["no_record"] > 0 and history["no_improvement"] > 0
        assert history["considered"] == sum(
            history[key] for key in ("no_record", "no_improvement", "delegated")
        )
        residents = [p for p in body["persons"] if p["home"] and p["id"] != VIEWER]
        assert history["kept_everything"] + history["choosing"] == len(residents)
        chosen = [d for d in body["delegations"] if d["delegate"] != VIEWER]
        assert history["delegated"] == len(chosen)
        edges = {(d["delegator"], d["category"], d["delegate"]) for d in chosen}
        assert history["reciprocal_pairs"] == sum(
            a < b and (b, topic, a) in edges for a, topic, b in edges
        ) == 2

    def test_scenario_is_reproducible_and_reports_live_judgments(
        self, client: TestClient
    ) -> None:
        first = client.get(SCENARIO_URL).json()
        assert first == client.get(SCENARIO_URL).json()
        assert first["live_judgments"] is False
        use_source(ScriptedSource({}))
        assert client.get(SCENARIO_URL).json()["live_judgments"] is True


class TestResolve:
    def test_every_resident_gets_one_ballot_per_question(
        self, client: TestClient
    ) -> None:
        result = resolve(client)

        assert result["viewer_eligible"] is True
        assert result["jurisdiction"] == "city"
        assert len(result["questions"]) == 14
        for item in result["questions"]:
            assert item["delegated"]["total_ballots"] == 241
            assert item["direct"]["total_ballots"] == 241
            assert item["metrics"]["voters"] == 241
            assert sum(c["votes"] for c in item["metrics"]["chain_lengths"]) == 241
            assert item["winner_changed"] == (
                set(item["delegated"]["winners"]) != set(item["direct"]["winners"])
            )

    def test_same_request_same_response(self, client: TestClient) -> None:
        body = {"viewer_delegations": delegations((TAXES, KEEPER))}
        assert resolve(client, GENERAL, **body) == resolve(client, GENERAL, **body)

    def test_without_delegations_the_viewer_uses_their_representative(
        self, client: TestClient
    ) -> None:
        receipt = question(resolve(client), "q01")["receipt"]
        assert receipt["outcome"] == "no_delegations"
        assert receipt["chain"] == [VIEWER]
        assert receipt["resolver"] == VIEWER
        assert receipt["representative"] == "d1-061"
        assert receipt["choice"] == ["yes"]
        assert not receipt["abstained"]

    def test_a_matching_question_goes_to_the_delegate(self, client: TestClient) -> None:
        result = resolve(client, viewer_delegations=delegations((TAXES, KEEPER)))
        receipt = question(result, "q01")["receipt"]  # Senior property tax freeze

        assert receipt["outcome"] == "delegated"
        assert receipt["category"] == TAXES
        assert receipt["chain"] == [VIEWER, KEEPER]
        assert receipt["resolver"] == KEEPER
        assert receipt["kept_because"] == "no_delegations"
        assert receipt["representative"] == "d1-061"
        assert receipt["choice"] == ["yes"]
        assert receipt["scores"][0]["probability"] >= receipt["threshold"]

    def test_the_first_ballot_cast_on_the_chain_wins_over_further_delegation(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        # Today's No at the first hop takes precedence over a downstream Yes.
        first, second = "d2-016", "d2-068"
        links = delegations((TAXES, first))
        today = question(resolve(client, viewer_delegations=links), "q03")
        receipt = today["receipt"]
        assert receipt["outcome"] == "delegated"
        assert receipt["chain"] == [VIEWER, first]
        assert receipt["resolver"] == first and receipt["choice"] == ["no"]
        assert receipt["kept_because"] == "direct_vote"
        assert receipt["representative"] is None

        # Until the same person votes, both their vote and ours pass onward.
        postpone_vote(monkeypatch, first)
        pending = question(resolve(client, viewer_delegations=links), "q03")
        onward = pending["receipt"]
        assert onward["chain"] == [VIEWER, first, second]
        assert onward["resolver"] == second and onward["choice"] == ["yes"]
        assert onward["kept_because"] == "direct_vote"
        assert pending["cast_so_far"] == today["cast_so_far"] - 1
        assert (
            pending["delegated"]["counts"]["yes"]
            >= today["delegated"]["counts"]["yes"] + 2
        )

    def test_no_matching_topic_uses_the_representative(
        self, client: TestClient
    ) -> None:
        result = resolve(client, viewer_delegations=delegations((TAXES, KEEPER)))
        receipt = question(result, "q39")["receipt"]  # Civilian police review board
        assert receipt["outcome"] == "none_available"
        assert receipt["resolver"] == VIEWER
        assert receipt["representative"] == "d1-061"
        assert receipt["choice"] == ["yes"]

    def test_one_ballot_fans_out_to_different_resolvers(
        self, client: TestClient
    ) -> None:
        result = resolve(
            client,
            viewer_delegations=delegations(
                (TAXES, KEEPER), (ENVIRONMENT, OTHER_KEEPER)
            ),
        )
        resolvers = {
            item["question_id"]: item["receipt"]["resolver"]
            for item in result["questions"]
        }
        assert resolvers["q01"] == KEEPER  # a tax question
        assert resolvers["q12"] == OTHER_KEEPER  # street tree planting
        assert resolvers["q39"] == VIEWER  # the police review board

    def test_a_narrower_category_overrules_the_broader_one(
        self, client: TestClient
    ) -> None:
        # The broad category is listed first and scores higher on this question.
        result = resolve(
            client,
            viewer_delegations=delegations(
                (ENVIRONMENT, KEEPER), (FROGS, OTHER_KEEPER)
            ),
        )
        receipt = question(result, "q10")["receipt"]  # Amazon amphibian habitat grant
        scores = {score["text"]: score["probability"] for score in receipt["scores"]}

        assert scores[ENVIRONMENT] > scores[FROGS] >= receipt["threshold"]
        assert receipt["category"] == FROGS
        assert receipt["set_aside"] == [ENVIRONMENT]
        assert receipt["resolver"] == OTHER_KEEPER

    def test_the_viewers_own_vote_overrides_their_delegation(
        self, client: TestClient
    ) -> None:
        result = resolve(
            client,
            viewer_delegations=delegations((TAXES, KEEPER)),
            viewer_votes={"q01": ["yes"]},
        )
        item = question(result, "q01")
        assert item["receipt"]["outcome"] == "direct_vote"
        assert item["receipt"]["resolver"] == VIEWER
        assert item["receipt"]["choice"] == ["yes"]
        assert item["receipt"]["representative"] is None
        assert item["inbox"]["answered"] is True

    def test_raising_the_threshold_to_one_stops_all_delegation(
        self, client: TestClient
    ) -> None:
        result = resolve(client, threshold=1.0)
        for item in result["questions"]:
            assert item["metrics"]["delegated_share"] == 0
            # Direct votes plus office votes, even with every topic excluded.
            covered = item["direct"]["abstentions"] - item["delegated"]["abstentions"]
            assert covered > 0
            assert item["metrics"]["representative_share"] == round(covered / 241, 4)

    def test_representatives_concentrate_votes_when_no_topic_matches(
        self, client: TestClient
    ) -> None:
        item = question(resolve(client, ADVISORY), "q68")  # Permanent standard time
        metrics = item["metrics"]
        assert metrics["delegated_share"] == 0
        assert metrics["representative_share"] == round(201 / 241, 4)
        assert metrics["largest_resolver"] in {"d1-061", "d2-014", "d3-004"}
        assert 1 / 4 < metrics["largest_share"] <= 81 / 241
        assert metrics["gini"] > 0
        assert item["direct"]["abstentions"] == 201
        assert item["delegated"]["abstentions"] == 0


class TestRepresentativeFallback:
    def test_representative_profile_identifies_the_office_ballot(
        self, client: TestClient
    ) -> None:
        viewer = client.get(f"{PEOPLE_URL}/{VIEWER}").json()
        assert viewer["representative_for"] is None
        covered = next(h for h in viewer["history"] if h["how"] == "representative")
        rep = covered["resolver"]
        profile = client.get(f"{PEOPLE_URL}/{rep}").json()
        assert profile["representative_for"] == "district-1"
        qid = covered["question_id"]
        entry = next(h for h in profile["history"] if h["question_id"] == qid)
        residents = client.get(f"{CITY_URL}/votes/{qid}").json()["residents"]
        district = [
            r for r in residents
            if r["how"] == "representative" and r["resolver"] == rep and r["person"] != rep
        ]
        assert 0 < len(district) == entry["votes_for_district"] <= entry["votes_for_others"]
        assert all(r["choice"] == entry["office_choice"] for r in district)
        assert entry["office_choice"] == covered["choice"]
        absent = next(h for h in profile["history"] if h["question_id"] == "q15")
        assert absent["office_choice"] is None and absent["votes_for_district"] == 0

    def test_silent_chain_uses_the_original_district_for_receipt_and_tally(
        self, client: TestClient
    ) -> None:
        # District 3's representative votes No. The viewer lives in District 1,
        # whose representative votes Yes, even when a District 3 delegate skips.
        links = delegations((TAXES, "d3-010"))
        routed = question(resolve(client, viewer_delegations=links), "q01")
        receipt = routed["receipt"]
        assert receipt["chain"] == [VIEWER, "d3-010"]
        assert receipt["representative"] == "d1-061"
        assert receipt["choice"] == ["yes"]
        assert routed["delegated"] == question(resolve(client), "q01")["delegated"]
        voted = question(
            resolve(client, viewer_delegations=links, viewer_votes={"q01": ["no"]}), "q01"
        )
        assert voted["receipt"]["representative"] is None
        before, after = routed["delegated"], voted["delegated"]
        assert after["counts"]["yes"] == before["counts"]["yes"] - 1
        assert after["counts"]["no"] == before["counts"]["no"] + 1
        assert after["abstentions"] == before["abstentions"]

    @pytest.mark.parametrize(
        "links,option", [([], "yes"), (delegations((TAXES, "d2-016")), "no")]
    )
    def test_explicit_abstention_declines_both_delegates_and_fallback(
        self, client: TestClient, links: list[dict[str, str]], option: str
    ) -> None:
        usual = question(resolve(client, viewer_delegations=links), "q01")
        skipped = question(
            resolve(client, viewer_delegations=links, viewer_abstentions=["q01"]), "q01"
        )
        receipt = skipped["receipt"]
        assert receipt["abstained"]
        assert receipt["representative"] is None and receipt["choice"] is None
        assert usual["receipt"]["choice"] == [option]
        assert usual["direct"] == skipped["direct"]
        before, after = usual["delegated"], skipped["delegated"]
        assert after["abstentions"] == before["abstentions"] + 1
        assert after["counts"][option] == before["counts"][option] - 1
        routing = post(
            client, TRACE_URL, question_id="q01", viewer_delegations=links,
            viewer_abstained=True,
        )["routing"]
        assert routing["viewer"]["abstained"]
        assert routing["viewer"]["choice"] is None
        assert routing["viewer"]["representative"] is None
        assert routing["outcomes"]["uncast"] == after["abstentions"]
        assert routing["metrics"] == skipped["metrics"]

    def test_abstaining_only_removes_the_viewers_own_ballot(self, client: TestClient) -> None:
        # Two District 3 voters reach the viewer on q45. Their own
        # representative votes No while the viewer's votes Yes.
        usual = question(resolve(client), "q45")
        skipped = question(resolve(client, viewer_abstentions=["q45"]), "q45")
        assert skipped["inbox"] == usual["inbox"]
        assert skipped["inbox"]["held"] == [
            {"voter": "d3-011", "home": "district-3"},
            {"voter": "d3-043", "home": "district-3"},
        ]
        before, after = usual["delegated"], skipped["delegated"]
        assert after["counts"]["yes"] == before["counts"]["yes"] - 1
        assert after["counts"]["no"] == before["counts"]["no"]
        assert after["abstentions"] == before["abstentions"] + 1

    def test_personal_abstention_still_forwards_an_incoming_vote(self, client: TestClient) -> None:
        # D2-001 reaches us on the library site. Their representative
        # votes No, but our chosen housing delegate votes Yes.
        skipped = question(resolve(client, ADVISORY, viewer_abstentions=["q60"]), "q60")
        forwarded = question(
            resolve(
                client, ADVISORY, viewer_abstentions=["q60"],
                viewer_delegations=delegations(("housing and land use", KEEPER)),
            ),
            "q60",
        )
        assert skipped["inbox"]["votes_for_others"] == 1
        assert forwarded["inbox"]["votes_for_others"] == 0
        assert forwarded["receipt"]["abstained"] and forwarded["receipt"]["choice"] is None
        before, after = skipped["delegated"], forwarded["delegated"]
        assert after["abstentions"] == before["abstentions"]
        assert after["counts"]["yes"] == before["counts"]["yes"] + 1
        assert after["counts"]["no"] == before["counts"]["no"] - 1

    @pytest.mark.parametrize(
        "url,body",
        [
            (RESOLVE_URL, {"ballot_paper": GENERAL, "viewer_abstentions": ["q34"]}),
            (RESOLVE_URL, {"ballot_paper": SPECIAL, "viewer_abstentions": ["q34"]}),
            (RESOLVE_URL, {
                "ballot_paper": GENERAL, "viewer_abstentions": ["q01"],
                "viewer_votes": {"q01": ["no"]},
            }),
            (TRACE_URL, {"question_id": "q01", "viewer_abstained": True, "viewer_vote": ["no"]}),
            (TRACE_URL, {"question_id": "q34", "viewer_abstained": True}),
        ],
    )
    def test_invalid_abstentions_are_rejected(
        self, client: TestClient, url: str, body: dict[str, Any]
    ) -> None:
        assert client.post(url, json=body).status_code == 422

    def test_missing_representative_leaves_a_real_gap_in_the_count(
        self, client: TestClient
    ) -> None:
        # q15's original delegation failed and the representative missed it.
        item = question(resolve(client, CLOSED_GENERAL), "q15")
        receipt = item["receipt"]
        assert receipt["representative"] == "d1-061"
        assert receipt["choice"] is None and not receipt["abstained"]
        assert item["delegated"]["abstentions"] > 0
        residents = client.get(f"{CITY_URL}/votes/q15").json()["residents"]
        viewer = next(r for r in residents if r["person"] == VIEWER)
        assert viewer["how"] == "abstained" and viewer["choice"] is None
        assert sum(r["choice"] is None for r in residents) == item["delegated"]["abstentions"]


class TestAnsweringForOthers:
    def test_the_viewer_is_not_issued_another_districts_ballot(
        self, client: TestClient
    ) -> None:
        result = resolve(client, SPECIAL)
        assert result["viewer_eligible"] is False
        assert result["jurisdiction"] == "district-2"
        for item in result["questions"]:
            assert item["receipt"] is None
            assert item["delegated"]["total_ballots"] == 80

    def test_but_answers_for_a_resident_who_delegated_to_them(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        postpone_vote(monkeypatch, HANDS_TRANSPORT_TO_VIEWER)
        item = question(resolve(client, SPECIAL), "q34")  # Bike lane on Main Street
        held = item["inbox"]["held"]
        assert {"voter": HANDS_TRANSPORT_TO_VIEWER, "home": "district-2"} in held
        assert item["inbox"]["votes_for_others"] == len(held) >= 1
        assert item["inbox"]["answered"] is False

    def test_held_votes_replace_their_representative_when_the_viewer_votes(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        postpone_vote(monkeypatch, HANDS_TRANSPORT_TO_VIEWER)
        waiting = question(resolve(client, SPECIAL), "q34")
        held = waiting["inbox"]["votes_for_others"]
        assert held >= 1

        answered = question(
            resolve(client, SPECIAL, viewer_votes={"q34": ["no"]}), "q34"
        )
        assert answered["inbox"]["answered"] is True
        # The district's representative voted Yes. Switching these ballots
        # to No must leave turnout unchanged and add no ballot for the viewer.
        before, after = waiting["delegated"], answered["delegated"]
        assert after["abstentions"] == before["abstentions"]
        assert after["counts"]["yes"] == before["counts"]["yes"] - held
        assert after["counts"]["no"] == before["counts"]["no"] + held
        assert answered["direct"] == waiting["direct"]

    def test_passing_a_held_vote_on_takes_it_out_of_the_inbox(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        postpone_vote(monkeypatch, HANDS_TRANSPORT_TO_VIEWER)
        result = resolve(
            client, SPECIAL, viewer_delegations=delegations((TRANSPORT, KEEPER))
        )
        item = question(result, "q34")
        assert item["inbox"]["votes_for_others"] == 0
        assert item["metrics"]["voters"] == 80


class TestWrittenCategories:
    def test_a_category_with_no_judgments_fails_closed(
        self, client: TestClient
    ) -> None:
        result = resolve(
            client,
            viewer_delegations=delegations((TAXES, KEEPER), (WRITTEN, OTHER_KEEPER)),
        )
        assert result["unjudged_categories"] == [WRITTEN]
        for item in result["questions"]:
            # Even the tax question stays: the rule does not route on partial scores.
            assert item["receipt"]["outcome"] == "router_unavailable"
            assert item["receipt"]["resolver"] == VIEWER

    def test_once_judged_a_written_category_routes(self, client: TestClient) -> None:
        use_source(ScriptedSource({"q12": 0.95}))  # Street tree planting bond
        judged = client.post(JUDGMENTS_URL, json={"category": WRITTEN}).json()
        assert judged["judgments"] == {
            "recorded": 0,
            "fetched": OPEN_QUESTIONS,
            "missing": 0,
        }

        use_source(None)  # resolution reads what was recorded
        result = resolve(client, viewer_delegations=delegations((WRITTEN, KEEPER)))
        assert result["unjudged_categories"] == []
        assert question(result, "q12")["receipt"]["resolver"] == KEEPER
        assert question(result, "q01")["receipt"]["outcome"] == "none_available"

    def test_detected_nesting_applies_to_a_written_category(
        self, client: TestClient
    ) -> None:
        # The written category scores below the environment on q12 but sits inside it.
        use_source(ScriptedSource({"q12": 0.75}, inside={(WRITTEN, ENVIRONMENT): 0.9}))
        judged = client.post(
            JUDGMENTS_URL, json={"category": WRITTEN, "held": [ENVIRONMENT]}
        ).json()
        assert judged["inside"] == [ENVIRONMENT]
        assert judged["contains"] == []
        assert judged["nesting"]["fetched"] == 2

        result = resolve(
            client,
            viewer_delegations=delegations(
                (ENVIRONMENT, KEEPER), (WRITTEN, OTHER_KEEPER)
            ),
        )
        receipt = question(result, "q12")["receipt"]
        assert receipt["category"] == WRITTEN
        assert receipt["set_aside"] == [ENVIRONMENT]
        assert receipt["resolver"] == OTHER_KEEPER


class TestJudgments:
    def test_a_pool_category_is_already_on_record(self, client: TestClient) -> None:
        body = client.post(
            JUDGMENTS_URL, json={"category": FROGS, "held": [ENVIRONMENT]}
        ).json()

        assert body["category"]["in_pool"] is True
        assert body["live"] is False
        assert body["judgments"] == {
            "recorded": OPEN_QUESTIONS,
            "fetched": 0,
            "missing": 0,
        }
        assert body["inside"] == [ENVIRONMENT]
        assert len(body["scores"]) == OPEN_QUESTIONS
        assert all(score["probability"] is not None for score in body["scores"])
        best = max(body["scores"], key=lambda score: score["probability"])
        assert best["question_id"] == "q10"

    def test_without_the_model_a_written_category_stays_unjudged(
        self, client: TestClient
    ) -> None:
        body = client.post(JUDGMENTS_URL, json={"category": WRITTEN}).json()
        assert body["category"]["in_pool"] is False
        assert body["live"] is False
        assert body["judgments"] == {
            "recorded": 0,
            "fetched": 0,
            "missing": OPEN_QUESTIONS,
        }
        assert all(score["probability"] is None for score in body["scores"])

    def test_answers_are_recorded_and_never_asked_twice(
        self, client: TestClient
    ) -> None:
        source = ScriptedSource({"q12": 0.9})
        use_source(source)
        first = client.post(JUDGMENTS_URL, json={"category": WRITTEN}).json()
        second = client.post(
            JUDGMENTS_URL, json={"category": "Protecting  URBAN wildlife"}
        ).json()

        assert first["live"] is True
        assert first["judgments"]["fetched"] == OPEN_QUESTIONS
        assert second["judgments"] == {
            "recorded": OPEN_QUESTIONS,
            "fetched": 0,
            "missing": 0,
        }
        assert (
            source.judge_calls == OPEN_QUESTIONS
        )  # one request per open question, once
        assert second["scores"] == first["scores"]

    def test_a_failing_model_is_reported_and_nothing_is_recorded(
        self, client: TestClient, stores: service.RuntimeStores
    ) -> None:
        source = ScriptedSource({}, fail=True)
        use_source(source)
        body = post(client, JUDGMENTS_URL, category=WRITTEN, held=[ENVIRONMENT])
        assert body["judgments"]["missing"] == OPEN_QUESTIONS
        assert len(body["failures"]) == 1
        assert source.judge_calls == 1 and source.nesting_calls == 0
        assert body["nesting"]["missing"] == 2
        assert len(stores.judgments) == 0

    def test_retry_only_asks_for_missing_scores_and_then_nesting(
        self, client: TestClient
    ) -> None:
        class Interrupted(ScriptedSource):
            def judge(
                self, question: Question, categories: Sequence[Category]
            ) -> Mapping[CategoryId, SourceAnswer]:
                self.fail = self.judge_calls == 1
                return super().judge(question, categories)

        source = Interrupted({}, default=0.81)
        use_source(source)
        first = post(client, JUDGMENTS_URL, category=WRITTEN, held=[ENVIRONMENT])
        assert first["judgments"] == {
            "recorded": 0, "fetched": 1, "missing": OPEN_QUESTIONS - 1
        }
        assert source.judge_calls == 2 and source.nesting_calls == 0
        assert first["nesting"]["missing"] == 2
        assert len(first["failures"]) == 1

        again = post(client, JUDGMENTS_URL, category=WRITTEN, held=[ENVIRONMENT])
        assert again["judgments"] == {
            "recorded": 1, "fetched": OPEN_QUESTIONS - 1, "missing": 0
        }
        assert source.judge_calls == OPEN_QUESTIONS + 1 and source.nesting_calls == 1
        assert again["nesting"]["fetched"] == 2
        assert all(score["probability"] == 0.81 for score in again["scores"])

    def test_pool_pairs_are_not_asked_about_nesting(self, client: TestClient) -> None:
        source = ScriptedSource({})
        use_source(source)
        client.post(
            JUDGMENTS_URL, json={"category": FROGS, "held": [ENVIRONMENT, TAXES]}
        )
        assert source.nesting_calls == 0 and source.judge_calls == 0

    @pytest.mark.parametrize("category", ["", "   ", "x" * 201])
    def test_invalid_category_text_is_rejected(
        self, client: TestClient, category: str
    ) -> None:
        assert (
            client.post(JUDGMENTS_URL, json={"category": category}).status_code == 422
        )


class TestValidate:
    def test_a_sound_delegation_is_accepted(self, client: TestClient) -> None:
        body = client.post(
            VALIDATE_URL, json={"proposed": {"category": TAXES, "delegate": KEEPER}}
        ).json()
        assert body["accepted"] is True
        assert body["reason"] is None and body["chain"] is None
        assert body["judged"] is True
        assert body["warnings"] == []
        assert body["category"]["id"] == create_category(TAXES).id

    def test_reciprocal_delegation_is_accepted_with_a_preview(
        self, client: TestClient
    ) -> None:
        body = client.post(
            VALIDATE_URL,
            json={
                "proposed": {
                    "category": TRANSPORT,
                    "delegate": HANDS_TRANSPORT_TO_VIEWER,
                }
            },
        ).json()
        assert body["accepted"] and body["reason"] is None
        assert body["chain"] == [VIEWER, HANDS_TRANSPORT_TO_VIEWER, VIEWER]
        assert "q33" in {warning["question_id"] for warning in body["warnings"]}

    def test_reciprocal_choices_follow_the_first_ballot(self, client: TestClient) -> None:
        links = delegations(("public libraries", "d1-062"))
        # This delegate has voted, so a possible cycle never becomes an actual one.
        skipped = question(resolve(client, ADVISORY, viewer_delegations=links), "q60")
        receipt = skipped["receipt"]
        assert receipt["chain"] == [VIEWER, "d1-062"]
        assert receipt["choice"] == ["yes"] and receipt["representative"] is None
        assert receipt["loop"] is None
        both = question(resolve(
            client, ADVISORY, viewer_delegations=links, viewer_votes={"q60": ["no"]},
        ), "q60")
        assert both["receipt"]["choice"] == ["no"]
        assert both["receipt"]["chain"] == [VIEWER]
        assert "d1-062" not in {v["voter"] for v in both["inbox"]["held"]}

    def test_reciprocal_fallback_and_open_inbox(self, client: TestClient) -> None:
        links = delegations(("public libraries", "d2-001"))
        waiting = question(resolve(client, ADVISORY, viewer_delegations=links), "q60")
        assert waiting["inbox"]["held"] == [{"voter": "d2-001", "home": "district-2"}]
        receipt = waiting["receipt"]
        assert receipt["chain"] == [VIEWER, "d2-001", VIEWER]
        assert receipt["representative"] == "d1-061" and receipt["choice"] == ["no"]
        traced = post(client, TRACE_URL, question_id="q60", viewer_delegations=links)["routing"]
        assert traced["viewer"]["chain"] == receipt["chain"]
        assert traced["metrics"] == waiting["metrics"]
        assert [step["person"] for step in traced["steps"]] == [VIEWER, "d2-001"]
        assert all(step["category"] == "public libraries" for step in traced["steps"])
        # Both districts voted No. Abstention removes just our own vote.
        abstained = question(resolve(
            client, ADVISORY, viewer_delegations=links, viewer_abstentions=["q60"],
        ), "q60")
        assert abstained["receipt"]["representative"] is None
        assert abstained["inbox"] == waiting["inbox"]
        answered = question(resolve(
            client, ADVISORY, viewer_delegations=links, viewer_votes={"q60": ["yes"]},
        ), "q60")
        assert answered["receipt"]["loop"] is None and answered["inbox"]["answered"]
        assert answered["inbox"]["held"] == waiting["inbox"]["held"]
        before, after = waiting["delegated"]["counts"], answered["delegated"]["counts"]
        assert after["no"] == before["no"] - 2
        assert after["yes"] == before["yes"] + 2
        assert abstained["delegated"]["counts"]["no"] == before["no"] - 1

    def test_reciprocal_inbox_in_another_district(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        postpone_vote(monkeypatch, HANDS_TRANSPORT_TO_VIEWER)
        links = delegations((TRANSPORT, HANDS_TRANSPORT_TO_VIEWER))
        item = question(resolve(client, SPECIAL, viewer_delegations=links), "q34")
        assert item["receipt"] is None
        assert HANDS_TRANSPORT_TO_VIEWER in {v["voter"] for v in item["inbox"]["held"]}

    def test_a_loop_that_depends_on_the_question_is_a_warning(
        self, client: TestClient
    ) -> None:
        # The delegate hands transportation to the viewer. Bike lane questions
        # match both categories, so on those the vote would come straight back.
        proposed = {"category": BIKE_LANES, "delegate": HANDS_TRANSPORT_TO_VIEWER}
        body = client.post(VALIDATE_URL, json={"proposed": proposed}).json()

        assert body["accepted"] is True
        assert [(w["ballot_paper"], w["question_id"]) for w in body["warnings"]] == [
            (SPECIAL, "q34"),
            (GENERAL, "q33"),
        ]

    def test_unanswered_mixed_category_loop_uses_representative(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        postpone_vote(monkeypatch, HANDS_TRANSPORT_TO_VIEWER)
        result = resolve(
            client,
            viewer_delegations=delegations((BIKE_LANES, HANDS_TRANSPORT_TO_VIEWER)),
        )
        item = question(result, "q33")  # Protected bike lane network
        assert [VIEWER, HANDS_TRANSPORT_TO_VIEWER] in [
            sorted(loop, reverse=True) for loop in item["metrics"]["loops"]
        ]
        assert item["receipt"]["kept_because"] == "loop"
        assert item["receipt"]["resolver"] == VIEWER
        assert item["receipt"]["chain"] == [VIEWER, HANDS_TRANSPORT_TO_VIEWER, VIEWER]
        assert item["receipt"]["representative"] == "d1-061"
        # A question that matches only one of the two categories does not loop.
        assert question(result, "q01")["metrics"]["loops"] == []

    def test_a_vote_breaks_a_potential_loop(self, client: TestClient) -> None:
        result = resolve(
            client,
            viewer_delegations=delegations((BIKE_LANES, HANDS_TRANSPORT_TO_VIEWER)),
        )
        receipt = question(result, "q33")["receipt"]
        assert receipt["loop"] is None
        assert receipt["chain"] == [VIEWER, HANDS_TRANSPORT_TO_VIEWER]
        assert receipt["kept_because"] == "direct_vote"
        assert receipt["choice"] == ["no"]

    def test_an_unknown_delegate_is_a_rejection_not_an_error(
        self, client: TestClient
    ) -> None:
        response = client.post(
            VALIDATE_URL, json={"proposed": {"category": TAXES, "delegate": "nobody"}}
        )
        assert response.status_code == 200
        assert response.json()["accepted"] is False
        assert "nobody" in response.json()["reason"]

    def test_delegating_a_category_twice_is_rejected(self, client: TestClient) -> None:
        body = client.post(
            VALIDATE_URL,
            json={
                "viewer_delegations": delegations((TAXES, KEEPER)),
                "proposed": {"category": "All things  TAXES", "delegate": OTHER_KEEPER},
            },
        ).json()
        assert body["accepted"] is False
        assert "already" in body["reason"]

    def test_a_written_category_is_accepted_but_reported_unjudged(
        self, client: TestClient
    ) -> None:
        body = client.post(
            VALIDATE_URL, json={"proposed": {"category": WRITTEN, "delegate": KEEPER}}
        ).json()
        assert body["accepted"] is True
        assert body["judged"] is False
        assert body["category"]["in_pool"] is False


class TestInvalidRequests:
    @pytest.mark.parametrize(
        "body",
        [
            {"ballot_paper": "no-such-paper"},
            {
                "ballot_paper": GENERAL,
                "viewer_delegations": delegations((TAXES, "nobody")),
            },
            {
                "ballot_paper": GENERAL,
                "viewer_delegations": delegations((TAXES, VIEWER)),
            },
            {
                "ballot_paper": GENERAL,
                "viewer_delegations": delegations(
                    (TAXES, KEEPER), (TAXES, OTHER_KEEPER)
                ),
            },
            {
                "ballot_paper": GENERAL,
                "viewer_votes": {"q34": "yes"},
            },  # not on this paper
            {"ballot_paper": GENERAL, "viewer_votes": {"q01": "maybe"}},
            {"ballot_paper": GENERAL, "threshold": 1.5},
            {
                "ballot_paper": GENERAL,
                "viewer_delegations": delegations(("x" * 201, KEEPER)),
            },
            {
                "ballot_paper": GENERAL,
                "viewer_delegations": delegations(
                    *[(f"topic {n}", KEEPER) for n in range(13)]
                ),
            },
        ],
    )
    def test_resolve_rejects(self, client: TestClient, body: dict[str, Any]) -> None:
        response = client.post(RESOLVE_URL, json=body)
        assert response.status_code == 422
        assert "detail" in response.json()

    def test_validate_rejects_an_invalid_existing_state(
        self, client: TestClient
    ) -> None:
        response = client.post(
            VALIDATE_URL,
            json={
                "viewer_delegations": delegations((TAXES, "nobody")),
                "proposed": {"category": ENVIRONMENT, "delegate": KEEPER},
            },
        )
        assert response.status_code == 422


def test_delegation_cache_location(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(service, "ENV_FILE", tmp_path / ".env.local")
    monkeypatch.delenv(service.CACHE_DIR_VARIABLE, raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    assert service._cache_directory() == service.REPO_ROOT / ".cache" / "delegation"

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setattr(service, "gettempdir", lambda: str(tmp_path))
    assert service._cache_directory() == tmp_path / "delegation"

    monkeypatch.setenv(service.CACHE_DIR_VARIABLE, str(tmp_path / "custom"))
    assert service._cache_directory() == tmp_path / "custom"


class TestLiveSwitch:
    """The default dependency asks the model only when told to, twice over."""

    def configure(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, text: str
    ) -> None:
        env_file = tmp_path / ".env.local"
        env_file.write_text(text, encoding="utf-8")
        monkeypatch.setattr(service, "ENV_FILE", env_file)
        monkeypatch.delenv("TYPESAFE_API_KEY", raising=False)
        monkeypatch.delenv(service.LIVE_VARIABLE, raising=False)
        service._jev_source.cache_clear()

    def teardown_method(self) -> None:
        service._jev_source.cache_clear()

    def test_a_key_alone_does_not_switch_live_judgments_on(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        self.configure(
            monkeypatch, tmp_path, "TYPESAFE_API_KEY=sk-test-not-a-real-key\n"
        )
        assert service.default_source() is None

    def test_the_switch_alone_is_not_enough(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        self.configure(monkeypatch, tmp_path, f"{service.LIVE_VARIABLE}=1\n")
        assert service.default_source() is None

    def test_adding_a_key_after_startup_enables_reviews(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        switch = f"{service.LIVE_VARIABLE}=1\n"
        self.configure(monkeypatch, tmp_path, switch)
        assert service.default_source() is None
        service.ENV_FILE.write_text(switch + "TYPESAFE_API_KEY=test-key\n", encoding="utf-8")
        assert service.default_source() is not None
        service.ENV_FILE.write_text(switch, encoding="utf-8")
        assert service.default_source() is None

    def test_key_and_switch_together_give_a_pinned_source(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        self.configure(
            monkeypatch,
            tmp_path,
            f"TYPESAFE_API_KEY=sk-test-not-a-real-key\n{service.LIVE_VARIABLE}=true\n",
        )
        source = service.default_source()
        assert source is not None
        assert source.model == "jev-1.14.0"
        assert "sk-test" not in repr(source)


def test_schema_literals_match_the_domain() -> None:
    assert set(get_args(OutcomeLiteral)) == {outcome.value for outcome in RouteOutcome}
    assert set(get_args(KeptLiteral)) == {reason.value for reason in KeepReason}
    assert set(get_args(PresetLiteral)) == set(PRESETS)


def test_routes_are_documented() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    paths = {path for path in schema["paths"] if path.startswith("/api/delegation")}
    assert paths == {
        SCENARIO_URL,
        VALIDATE_URL,
        JUDGMENTS_URL,
        HISTORY_URL,
        RESOLVE_URL,
        PEOPLE_URL + "/{person_id}",
        CITY_URL,
        TRACE_URL,
        BACKTEST_URL,
        CITY_URL + "/votes/{question_id}",
        RECOMMEND_URL,
        SCORECARD_URL,
    }
    for path in paths:
        for operation in schema["paths"][path].values():
            assert operation["tags"] == ["delegation"]
            assert operation["summary"] and operation["description"]


class TestClosedPapers:
    def test_a_closed_paper_ignores_the_request(self, client: TestClient) -> None:
        plain = resolve(client, CLOSED_GENERAL)
        changed = resolve(
            client,
            CLOSED_GENERAL,
            viewer_delegations=delegations((TRANSPORT, KEEPER)),
            viewer_votes={"q11": ["yes"]},
            viewer_abstentions=["q15"],
            threshold=0.95,
        )
        assert plain == changed
        assert plain["status"] == "closed"
        assert plain["closes_in_days"] < 0
        assert plain["threshold"] == 0.7

    def test_history_uses_the_starting_account(self, client: TestClient) -> None:
        starting = {
            d["category"]: d["delegate"]
            for d in client.get(SCENARIO_URL).json()["viewer_delegations"]
        }
        receipt = question(resolve(client, CLOSED_GENERAL), "q11")["receipt"]
        # Zoo conservation fund for Amazon tree frogs: the narrow category wins.
        assert receipt["outcome"] == "delegated"
        assert receipt["category"] == FROGS
        assert receipt["chain"] == [VIEWER, starting[FROGS]]
        assert receipt["kept_because"] == "direct_vote"
        assert receipt["choice"] == ["yes"]

    def test_the_viewer_voted_on_some_past_questions_despite_a_delegation(
        self, client: TestClient
    ) -> None:
        receipt = question(resolve(client, CLOSED_BUDGET), "q25")["receipt"]
        assert receipt["outcome"] == "direct_vote"
        assert receipt["choice"] in (["yes"], ["no"])

    def test_an_open_paper_reports_its_deadline(self, client: TestClient) -> None:
        result = resolve(client, SPECIAL)
        assert (result["status"], result["closes_in_days"]) == ("open", 3)


class TestProfile:
    def profile(self, client: TestClient, person: str) -> dict[str, Any]:
        response = client.get(f"{PEOPLE_URL}/{person}")
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()
        return body

    def test_counts_add_up_and_history_is_newest_first(
        self, client: TestClient
    ) -> None:
        body = self.profile(client, "d2-022")
        stats, history = body["stats"], body["history"]
        issued = [entry for entry in history if entry["issued"]]

        assert body["person"]["username"]
        # A District 2 resident is issued the city papers and their district's.
        assert stats["votes_issued"] == len(issued) == 35 + 4
        assert (
            stats["voted_personally"] + stats["delegated"]
            + stats["representative"] + stats["abstained"]
            == stats["votes_issued"]
        )
        assert stats["delegation_rate"] == round(
            stats["delegated"] / stats["votes_issued"], 4
        )
        assert [entry["closed_days_ago"] for entry in history] == sorted(
            entry["closed_days_ago"] for entry in history
        )
        assert stats["categories_handed_over"] == len(body["delegations"])

    def test_a_delegated_vote_names_its_category_chain_and_resolver(
        self, client: TestClient
    ) -> None:
        history = self.profile(client, "d2-022")["history"]
        delegated = [entry for entry in history if entry["how"] == "delegated"]
        assert delegated
        for entry in delegated:
            assert entry["category"]
            assert entry["chain"][0] == "d2-022"
            assert entry["chain"][-1] == entry["resolver"] != "d2-022"
        for entry in history:
            if entry["how"] == "voted":
                assert entry["resolver"] == "d2-022" and entry["choice"]

    def test_the_viewers_profile_is_their_starting_account(
        self, client: TestClient
    ) -> None:
        body = self.profile(client, VIEWER)
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        assert body["delegations"] == starting
        assert body["stats"]["delegators"] == len(body["received"]) == 9
        issued = [entry for entry in body["history"] if entry["issued"]]
        assert len(issued) == 40
        assert body["stats"]["voted_personally"] == 22
        assert body["stats"]["representative"] == 10
        assert body["stats"]["delegated"] == 7
        assert body["stats"]["abstained"] == 1
        for entry in issued:
            if entry["how"] == "representative":
                assert entry["resolver"] == "d1-061" and entry["choice"] is not None
        # A stored comparison choice on another district's paper isn't
        # a vote. The person who reached us there gets their own representative.
        assert all(entry["question_id"] != "q64" for entry in body["history"])
        residents = client.get(f"{CITY_URL}/votes/q64").json()["residents"]
        voter = next(r for r in residents if r["person"] == "d2-075")
        assert voter["how"] == "representative" and voter["resolver"] == "d2-014"

    def test_an_outsider_has_no_votes_of_their_own_but_decides_for_others(
        self, client: TestClient
    ) -> None:
        body = self.profile(client, "out-16")
        assert body["person"]["home"] is None
        assert body["stats"]["votes_issued"] == 0
        assert body["stats"]["delegation_rate"] is None
        assert body["stats"]["votes_decided_for_others"] > 0
        assert body["stats"]["largest_share"] > 0
        assert all(not entry["issued"] for entry in body["history"])

    def test_a_residents_profile_lists_their_past_votes(
        self, client: TestClient
    ) -> None:
        body = self.profile(client, "d2-022")
        past = body["past"]
        switch = client.get(SCENARIO_URL).json()["history"]["switch_day"]
        assert past and all(entry["closed_days_ago"] > -switch for entry in past)
        assert {entry["jurisdiction"] for entry in past} <= {"city", "district-2"}
        days = [entry["closed_days_ago"] for entry in past]
        assert days == sorted(days)  # most recent first
        for entry in past:
            assert entry["voted"] == (entry["choice"] is not None)
        assert any(entry["voted"] for entry in past)
        assert any(not entry["voted"] for entry in past)

    def test_outsiders_have_no_past_votes(self, client: TestClient) -> None:
        # The viewer's authored record is checked in TestViewerRecord
        assert self.profile(client, "out-16")["past"] == []

    def test_profiles_never_change(self, client: TestClient) -> None:
        assert self.profile(client, "d1-078") == self.profile(client, "d1-078")

    def test_an_unknown_person_is_rejected(self, client: TestClient) -> None:
        assert client.get(f"{PEOPLE_URL}/nobody").status_code == 422


class TestCategoryHistory:
    def history(
        self, client: TestClient, scope: str, category: str = WRITTEN, **options: Any
    ) -> dict[str, Any]:
        return post(client, HISTORY_URL, category=category, scope=scope, **options)

    def finish(self, client: TestClient, scope: str) -> dict[str, Any]:
        """Resume the missing questions in bounded batches, just as the hub does."""
        result = self.history(client, scope)
        missing = result["judgments"]["missing"]
        while missing:
            result = self.history(client, scope, allow_live=True)
            assert not result["failures"]
            fetched = result["judgments"]["fetched"]
            assert 0 < fetched <= service.HISTORY_BATCH_SIZE
            assert result["judgments"]["missing"] == missing - fetched
            missing -= fetched
        return result

    def test_only_explicit_custom_history_requests_can_spend(
        self, client: TestClient
    ) -> None:
        source = ScriptedSource({})
        use_source(source)
        for category, scope in [(TAXES.upper(), "record"), (WRITTEN, "all"), (" ", "replay")]:
            response = client.post(
                HISTORY_URL, json={"category": category, "scope": scope, "allow_live": True}
            )
            assert response.status_code == 422

        for scope, total in [("record", 260), ("replay", 47)]:
            body = self.history(client, scope)
            assert body["live"] and not body["limited"]
            assert body["scope"] == scope and body["model"] == source.model
            assert body["category"]["text"] == WRITTEN and not body["category"]["in_pool"]
            assert body["judgments"] == {"recorded": 0, "fetched": 0, "missing": total}
            assert body["matches"] == [] and body["failures"] == []
        assert source.judge_calls == source.nesting_calls == 0
        use_source(None)
        offline = self.history(client, "record", allow_live=True)
        assert not offline["live"] and offline["judgments"]["missing"] == 260

    def test_a_completed_record_compares_the_same_votes_as_a_matching_pool_topic(
        self, client: TestClient
    ) -> None:
        # Reproduce just the direct tax record, with every match on the boundary.
        choice = service._simulation().choice
        assert choice is not None
        own = choice.records[create_category(TAXES).id].own
        source = ScriptedSource(dict.fromkeys(own, 0.7), default=0.699)
        use_source(source)
        first = self.history(client, "record", allow_live=True)
        assert first["judgments"] == {"recorded": 0, "fetched": 16, "missing": 244}
        assert first["matches"]
        partial = post(client, RECOMMEND_URL, category=WRITTEN, include_ballots=True)
        assert partial["record"] is None and partial["matches"] == []
        assert partial["ballots"] == []
        assert partial["representative"] is None and partial["recommended"] is None
        assert source.judge_calls == 16

        done = self.finish(client, "record")
        assert done["threshold"] == 0.7
        assert {match["question_id"] for match in done["matches"]} == set(own)
        assert all(m["title"] and m["probability"] == 0.7 for m in done["matches"])
        assert source.judge_calls == 260 and source.nesting_calls == 0
        use_source(None)
        cached = self.history(client, "record", "Protecting  URBAN wildlife", allow_live=True)
        assert not cached["live"] and cached["matches"] == done["matches"]
        assert cached["judgments"] == {"recorded": 260, "fetched": 0, "missing": 0}

        expected = post(client, RECOMMEND_URL, category=TAXES, person=KEEPER, include_ballots=True)
        actual = post(client, RECOMMEND_URL, category=WRITTEN, person=KEEPER, include_ballots=True)
        assert actual["record"] == {**expected["record"], "topic": WRITTEN}
        assert actual["representative"] == expected["representative"]
        assert actual["matches"] == expected["matches"]
        assert actual["ballots"] and actual["ballots"] == expected["ballots"]
        assert expected["recommended"] is not None
        assert actual["recommended"] == expected["recommended"]
        never = post(client, RECOMMEND_URL, category=WRITTEN, preset="never-voted")
        assert never["record"]["questions"] == len(own) and never["record"]["your_votes"] == 0
        assert never["matches"] == [] and never["recommended"] is None
        assert never["representative"] is None
        assert self.history(client, "replay")["judgments"]["missing"] == 47
        assert self.history(client, "record", "another topic")["judgments"]["missing"] == 260

    def test_a_complete_but_empty_record_does_not_borrow_other_votes(
        self, client: TestClient
    ) -> None:
        use_source(ScriptedSource({}))
        assert self.finish(client, "record")["matches"] == []
        advice = post(client, RECOMMEND_URL, category=WRITTEN)
        assert advice["record"] == {"topic": WRITTEN, "questions": 0, "your_votes": 0}
        assert advice["matches"] == [] and advice["recommended"] is None
        assert advice["representative"] is None

    def test_replay_updates_previews_but_never_rewrites_the_closed_paper(
        self, client: TestClient
    ) -> None:
        scenario = service._scenario()
        taxes = create_category(TAXES).id
        source = ScriptedSource({
            q.id: scenario.judgments[q.id, taxes]
            for paper in scenario.closed_papers for q in paper.paper.questions
        })
        use_source(source)
        written = delegations((WRITTEN, KEEPER))
        pool = delegations((TAXES, KEEPER))
        original = resolve(client, CLOSED_GENERAL)
        before = post(client, SCORECARD_URL, delegations=written)
        assert before["unjudged_categories"] == [WRITTEN]
        preview = post(client, BACKTEST_URL, before=[], after=written)
        assert preview["unjudged_categories"] == [WRITTEN]
        assert preview["after"]["delegated"] == 0 and source.judge_calls == 0

        self.finish(client, "replay")
        assert source.judge_calls == 47 and source.nesting_calls == 0
        use_source(None)
        after = post(client, SCORECARD_URL, delegations=written)
        assert after["unjudged_categories"] == []
        assert after["rows"] != before["rows"]
        assert after["rows"] == post(client, SCORECARD_URL, delegations=pool)["rows"]
        updated = post(client, BACKTEST_URL, before=[], after=written)
        assert updated["unjudged_categories"] == []
        assert updated["after"] == post(client, BACKTEST_URL, before=[], after=pool)["after"]
        assert updated["after"]["delegated"] > 0
        assert resolve(client, CLOSED_GENERAL, viewer_delegations=written) == original
        assert post(client, RECOMMEND_URL, category=WRITTEN)["record"] is None
        review = post(client, JUDGMENTS_URL, category=WRITTEN, allow_live=False)
        assert review["judgments"]["missing"] == OPEN_QUESTIONS

    def test_a_payment_failure_stops_immediately_and_retries_only_missing_questions(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        class Interrupted(ScriptedSource):
            def judge(
                self, question: Question, categories: Sequence[Category]
            ) -> Mapping[CategoryId, SourceAnswer]:
                if self.judge_calls == 1:
                    self.judge_calls += 1
                    raise JudgmentUnavailable("HTTP 402")
                return super().judge(question, categories)

        capped = replace(stores, usage=tmp_path / "usage.json", daily_history_cap=48)
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = Interrupted({}, default=0.8)
        use_source(source)
        first = self.history(client, "replay", allow_live=True)
        assert len(first["failures"]) == 1 and "402" in first["failures"][0]
        assert first["judgments"] == {"recorded": 0, "fetched": 1, "missing": 46}
        assert source.judge_calls == service._used_today(capped, "history") == 2
        paused = self.history(client, "replay", WRITTEN.upper())
        assert paused["matches"] == first["matches"] and source.judge_calls == 2
        done = self.finish(client, "replay")
        assert len(done["matches"]) == 47
        assert source.judge_calls == service._used_today(capped, "history") == 48

    def test_slow_review_yields_after_a_question_and_resumes(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        now = 0.0

        class SlowSource(ScriptedSource):
            def judge(
                self, question: Question, categories: Sequence[Category]
            ) -> Mapping[CategoryId, SourceAnswer]:
                nonlocal now
                now += service.HISTORY_BATCH_SECONDS
                return super().judge(question, categories)

        source = SlowSource({})
        use_source(source)
        monkeypatch.setattr(service, "monotonic", lambda: now)
        first = self.history(client, "record", allow_live=True)
        assert first["judgments"] == {"recorded": 0, "fetched": 1, "missing": 259}
        second = self.history(client, "record", allow_live=True)
        assert second["judgments"] == {"recorded": 1, "fetched": 1, "missing": 258}
        assert not first["failures"] and not second["failures"]
        assert source.judge_calls == 2

    def test_saved_batches_survive_restarting_the_service(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        source = ScriptedSource({}, default=0.8)
        use_source(source)
        first = self.history(client, "replay", allow_live=True)
        reopened = replace(stores, judgments=JudgmentStore(tmp_path / "judgments.jsonl"))
        app.dependency_overrides[service.default_stores] = lambda: reopened
        remaining = self.history(client, "replay", WRITTEN.upper())
        assert remaining["matches"] == first["matches"]
        assert remaining["judgments"]["recorded"] == first["judgments"]["fetched"]
        self.finish(client, "replay")
        assert source.judge_calls == 47

    def test_history_has_a_separate_shared_daily_limit_and_remains_readable(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = replace(stores, usage=tmp_path / "usage.json", daily_history_cap=2)
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = ScriptedSource({}, default=0.8)
        use_source(source)
        partial = self.history(client, "record", allow_live=True)
        assert partial["limited"] and len(partial["matches"]) == 2
        assert partial["judgments"] == {"recorded": 0, "fetched": 2, "missing": 258}
        cached = self.history(client, "record", allow_live=True)
        assert cached["matches"] == partial["matches"]
        assert cached["judgments"] == {"recorded": 2, "fetched": 0, "missing": 258}
        other = self.history(client, "replay", "a different topic", allow_live=True)
        assert other["limited"] and other["judgments"]["missing"] == 47
        assert source.judge_calls == service._used_today(capped, "history") == 2
        assert service._used_today(capped) == 0

    @pytest.mark.parametrize(("category_cap", "history_cap"), [(0, 10), (10, 0)])
    def test_zero_cap_disables_history(
        self, client: TestClient, stores: service.RuntimeStores, category_cap: int, history_cap: int
    ) -> None:
        capped = replace(stores, daily_cap=category_cap, daily_history_cap=history_cap)
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = ScriptedSource({})
        use_source(source)
        body = self.history(client, "record", allow_live=True)
        assert not body["live"] and body["judgments"]["missing"] == 260
        assert source.judge_calls == 0


class TestDailyAllowance:
    def test_read_only_review_does_not_ask_the_model(self, client: TestClient) -> None:
        source = ScriptedSource({})
        use_source(source)
        review = post(
            client, JUDGMENTS_URL, category=WRITTEN, held=[TAXES], allow_live=False
        )
        assert not review["live"]
        assert review["judgments"]["missing"] == OPEN_QUESTIONS
        assert review["nesting"]["missing"] == 2
        assert source.judge_calls == source.nesting_calls == 0

    def test_expired_review_skips_live_work_and_preserves_allowance(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        capped = replace(stores, usage=tmp_path / "usage.json", daily_cap=1)
        app.dependency_overrides[service.default_stores] = lambda: capped
        monkeypatch.setattr(service, "REVIEW_SECONDS", 0)
        source = ScriptedSource({})
        use_source(source)
        review = post(client, JUDGMENTS_URL, category=WRITTEN, held=[TAXES])
        assert review["judgments"]["missing"] == OPEN_QUESTIONS and review["failures"]
        assert source.judge_calls == source.nesting_calls == 0
        assert service._allowance_left(capped)

    def test_category_only_mode_never_sends_drafts(
        self, client: TestClient, stores: service.RuntimeStores
    ) -> None:
        capped = replace(stores, daily_measure_cap=0)
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = ScriptedSource({})
        use_source(source)
        scenario = client.get(SCENARIO_URL).json()
        assert scenario["live_judgments"] and not scenario["live_measures"]
        draft = post(client, TRACE_URL, **DRAFT)
        assert draft["source"] == "limited" and source.judge_calls == 0

    def test_zero_cap_blocks_nesting_even_for_a_pool_category(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = replace(stores, usage=tmp_path / "usage.json", daily_cap=0)
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = ScriptedSource({})
        use_source(source)
        body = post(client, JUDGMENTS_URL, category=ENVIRONMENT, held=[WRITTEN])
        assert body["limited"] is True
        assert body["judgments"]["recorded"] == OPEN_QUESTIONS
        assert body["nesting"]["missing"] == 2
        assert source.judge_calls == source.nesting_calls == 0

    def test_nesting_only_counts_once_and_is_free_to_replay(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = replace(stores, usage=tmp_path / "usage.json", daily_cap=1)
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = ScriptedSource({}, inside={(WRITTEN, ENVIRONMENT): 0.99})
        use_source(source)
        first = post(client, JUDGMENTS_URL, category=ENVIRONMENT, held=[WRITTEN])
        assert first["nesting"]["fetched"] == 2
        assert first["contains"] == [WRITTEN]
        assert not service._allowance_left(capped)
        replay = post(client, JUDGMENTS_URL, category=ENVIRONMENT, held=[WRITTEN])
        assert replay["limited"] is False
        assert replay["nesting"]["recorded"] == 2
        assert replay["contains"] == [WRITTEN]
        other = post(client, JUDGMENTS_URL, category=TAXES, held=[WRITTEN])
        assert other["limited"] is True
        assert source.judge_calls == 0 and source.nesting_calls == 1

    def test_request_reserves_before_asking_even_if_nothing_is_returned(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = replace(stores, usage=tmp_path / "usage.json", daily_cap=1)
        app.dependency_overrides[service.default_stores] = lambda: capped

        class Failing(ScriptedSource):
            def judge(
                self, question: Question, categories: Sequence[Category]
            ) -> Mapping[CategoryId, SourceAnswer]:
                assert not service._allowance_left(capped)
                return super().judge(question, categories)

        source = Failing({}, fail=True)
        use_source(source)
        first = post(client, JUDGMENTS_URL, category=WRITTEN)
        assert first["limited"] is False and first["failures"]
        again = post(client, JUDGMENTS_URL, category=WRITTEN)
        assert again["limited"] is True and source.judge_calls == 1

    def test_overlapping_reviews_share_one_evaluation(
        self, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = replace(stores, usage=tmp_path / "usage.json", daily_cap=1)
        started, retrying = Event(), Event()

        class Overlap(ScriptedSource):
            def judge(
                self, question: Question, categories: Sequence[Category]
            ) -> Mapping[CategoryId, SourceAnswer]:
                started.set()
                assert retrying.wait(timeout=5)
                return super().judge(question, categories)

        source = Overlap({})
        request = JudgmentsRequest(category=WRITTEN, held=[ENVIRONMENT])
        with ThreadPoolExecutor(max_workers=2) as workers:
            first = workers.submit(service.judgments_response, request, capped, source)
            assert started.wait(timeout=5)
            equivalent = JudgmentsRequest(category=WRITTEN.upper(), held=[ENVIRONMENT])
            second = workers.submit(service.judgments_response, equivalent, capped, source)
            retrying.set()
            reviewed, replay = first.result(), second.result()
        assert not reviewed.limited and not replay.limited
        assert reviewed.judgments.fetched == replay.judgments.recorded == OPEN_QUESTIONS
        assert reviewed.nesting.fetched == replay.nesting.recorded == 2
        assert reviewed.scores == replay.scores
        assert source.judge_calls == OPEN_QUESTIONS and source.nesting_calls == 1

    def test_new_categories_stop_at_the_days_allowance(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = service.RuntimeStores(
            judgments=stores.judgments,
            nesting=stores.nesting,
            usage=tmp_path / "usage.json",
            daily_cap=1,
        )
        app.dependency_overrides[service.default_stores] = lambda: capped
        source = ScriptedSource({})
        use_source(source)

        first = client.post(JUDGMENTS_URL, json={"category": WRITTEN}).json()
        second = client.post(JUDGMENTS_URL, json={"category": "street murals"}).json()

        assert first["limited"] is False
        assert first["judgments"]["fetched"] == OPEN_QUESTIONS
        assert second["limited"] is True
        assert second["judgments"]["missing"] == OPEN_QUESTIONS
        assert source.judge_calls == OPEN_QUESTIONS

    def test_a_category_already_on_record_does_not_use_the_allowance(
        self, client: TestClient, stores: service.RuntimeStores, tmp_path: Path
    ) -> None:
        capped = service.RuntimeStores(
            judgments=stores.judgments,
            nesting=stores.nesting,
            usage=tmp_path / "usage.json",
            daily_cap=1,
        )
        app.dependency_overrides[service.default_stores] = lambda: capped
        use_source(ScriptedSource({}))

        client.post(JUDGMENTS_URL, json={"category": WRITTEN})
        again = client.post(JUDGMENTS_URL, json={"category": WRITTEN}).json()
        assert again["limited"] is False
        assert again["judgments"]["recorded"] == OPEN_QUESTIONS


class TestMeasures:
    def scenario(self, client: TestClient) -> dict[str, Any]:
        body: dict[str, Any] = client.get(SCENARIO_URL).json()
        return body

    def measures(self, client: TestClient) -> dict[str, dict[str, Any]]:
        return {
            item["id"]: item
            for paper in self.scenario(client)["ballot_papers"]
            for item in paper["questions"]
        }

    def test_the_city_and_its_districts_are_named(self, client: TestClient) -> None:
        body = self.scenario(client)
        names = {item["id"]: item["name"] for item in body["jurisdictions"]}
        assert body["city"] == names["city"] == "Port Alder"
        assert names["district-2"] == "Harbor"

    def test_a_measure_carries_what_the_ballot_paper_prints(
        self, client: TestClient
    ) -> None:
        bond = self.measures(client)["q21"]  # School construction bond
        assert bond["label"].startswith("Measure ") and bond["kind"] == "Bond"
        assert bond["ballot_type"] == "single_choice"
        assert bond["method"] == "plurality"
        assert bond["wording"].startswith("Shall ")
        assert bond["fiscal"] and bond["placed_by"]
        assert bond["argument_for"] and bond["argument_against"]
        assert bond["site"] is None

    def test_every_open_and_closed_measure_offers_yes_or_no(self, client: TestClient) -> None:
        measures = self.measures(client)
        assert len(measures) == 68
        for measure in measures.values():
            assert (measure["ballot_type"], measure["method"]) == ("single_choice", "plurality")
            assert [option["id"] for option in measure["options"]] == ["yes", "no"]
        assert measures["q34"]["site"] == [0.3, 0.3]  # Bike lane on Main Street

    def test_residents_have_a_location_and_outsiders_do_not(
        self, client: TestClient
    ) -> None:
        persons = {p["id"]: p for p in self.scenario(client)["persons"]}
        x, y = persons[VIEWER]["location"]
        assert 0 <= x <= 1 and 0.5 <= y <= 1  # Northside is the north half
        assert persons["out-00"]["location"] is None

    def test_papers_say_when_they_opened(self, client: TestClient) -> None:
        for paper in self.scenario(client)["ballot_papers"]:
            assert paper["opens_in_days"] < paper["closes_in_days"]
            if paper["status"] == "open":
                assert paper["opens_in_days"] <= 0

    def test_the_viewers_past_changes_are_listed_newest_first(
        self, client: TestClient
    ) -> None:
        changes = self.scenario(client)["viewer_changes"]
        days = [change["day"] for change in changes]
        assert days == sorted(days, reverse=True) and days[0] < 0
        moved = [c for c in changes if c["before"] and c["after"]]
        assert {c["category"] for c in moved} == {
            TAXES,
            "housing and land use",
            "the environment and conservation",
        }


class TestYesNoBallots:
    @pytest.mark.parametrize("answer", ["yes", "no"])
    def test_advisory_votes_count_one_answer(self, client: TestClient, answer: str) -> None:
        choices = {qid: [answer] for qid in ("q60", "q66", "q68")}
        result = resolve(client, ADVISORY, viewer_votes=choices)
        for qid in choices:
            item = question(result, qid)
            assert item["receipt"]["choice"] == [answer]
            tally = item["delegated"]
            assert tally["method"] == "plurality" and tally["rounds"] == []
            assert set(tally["counts"]) == {"yes", "no"}
            assert sum(tally["counts"].values()) == tally["total_ballots"] - tally["abstentions"]

    def test_a_direct_vote_overrides_one_representative_ballot(self, client: TestClient) -> None:
        waiting = question(resolve(client, ADVISORY), "q66")
        own = question(resolve(client, ADVISORY, viewer_votes={"q66": ["yes"]}), "q66")
        assert waiting["receipt"]["choice"] == ["no"]
        before, after = waiting["delegated"], own["delegated"]
        assert after["counts"]["yes"] == before["counts"]["yes"] + 1
        assert after["counts"]["no"] == before["counts"]["no"] - 1
        assert after["abstentions"] == before["abstentions"]

    @pytest.mark.parametrize("qid,choice", [
        ("q66", ["leaf", "waves", "lighthouse", "current"]), ("q60", ["pier"]),
        ("q60", ["civic", "depot"]), ("q66", ["yes", "no"]),
    ])
    def test_obsolete_choices_are_rejected(self, client: TestClient, qid: str, choice: list[str]) -> None:
        response = client.post(RESOLVE_URL, json={"ballot_paper": ADVISORY, "viewer_votes": {qid: choice}})
        assert response.status_code == 422

    def test_a_library_vote_covers_the_viewer_and_the_votes_they_hold(
        self, client: TestClient
    ) -> None:
        waiting = question(resolve(client, ADVISORY), "q60")
        held = waiting["inbox"]["votes_for_others"]
        assert held >= 1 and waiting["receipt"]["choice"] == ["no"]
        links = delegations(("housing and land use", "d2-016"))
        passed = question(resolve(client, ADVISORY, viewer_delegations=links), "q60")
        assert passed["receipt"]["resolver"] == "d2-016"
        assert passed["inbox"]["votes_for_others"] == 0
        answered = question(resolve(
            client, ADVISORY, viewer_delegations=links, viewer_votes={"q60": ["yes"]},
        ), "q60")
        assert answered["receipt"]["outcome"] == "direct_vote"
        assert answered["inbox"]["held"] == waiting["inbox"]["held"]
        before, after = waiting["delegated"]["counts"], answered["delegated"]["counts"]
        assert after["yes"] == before["yes"] + held + 1
        assert after["no"] == before["no"] - held - 1

    def test_a_yes_no_question_takes_exactly_one_option(
        self, client: TestClient
    ) -> None:
        for choice in (["yes", "no"], [], ["maybe"]):
            response = client.post(
                RESOLVE_URL,
                json={"ballot_paper": GENERAL, "viewer_votes": {"q01": choice}},
            )
            assert response.status_code == 422, choice

    @pytest.mark.parametrize("paper,qid", [("district-2-special-1", "q41"), ("city-advisory-1", "q67")])
    def test_closed_advisory_questions_count_each_vote_once(
        self, client: TestClient, paper: str, qid: str
    ) -> None:
        item = question(resolve(client, paper), qid)
        for name in ("delegated", "direct"):
            tally = item[name]
            assert tally["method"] == "plurality"
            assert set(tally["counts"]) == {"yes", "no"}
            assert sum(tally["counts"].values()) == tally["total_ballots"] - tally["abstentions"]


class TestTurnout:
    def test_not_everyone_votes_on_a_closed_question(self, client: TestClient) -> None:
        for item in resolve(client, CLOSED_GENERAL)["questions"]:
            direct = item["direct"]
            turnout = 1 - direct["abstentions"] / direct["total_ballots"]
            assert 0.3 < turnout < 0.9
            assert 0 < item["cast_so_far"] < 261

    def test_an_open_paper_counts_only_the_ballots_cast_so_far(
        self, client: TestClient
    ) -> None:
        late = question(resolve(client, ADVISORY), "q68")  # 16 days left
        soon = question(resolve(client, SPECIAL), "q34")  # 3 days left
        assert late["cast_so_far"] / 261 < soon["cast_so_far"] / 261

    def test_a_delegate_who_has_not_voted_yet_is_reported_with_their_day(
        self, client: TestClient
    ) -> None:
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        waiting = [
            item["receipt"]
            for paper in (GENERAL, "district-1-special-3")
            for item in resolve(client, paper, viewer_delegations=starting)["questions"]
            if item["receipt"]["resolver_votes_in_days"] is not None
        ]
        assert waiting
        for receipt in waiting:
            assert receipt["resolver"] != VIEWER
            assert receipt["representative"] == "d1-061"
            assert receipt["choice"] is not None
            assert receipt["resolver_votes_in_days"] > 0

    def test_the_viewer_is_never_reported_as_due(self, client: TestClient) -> None:
        for item in resolve(client)["questions"]:
            assert item["receipt"]["resolver_votes_in_days"] is None


class TestDatedHistory:
    def test_a_closed_paper_uses_the_delegate_of_its_day(
        self, client: TestClient
    ) -> None:
        starting = {
            d["category"]: d["delegate"]
            for d in client.get(SCENARIO_URL).json()["viewer_delegations"]
        }
        # The plastic bag ban closed before the viewer moved the environment
        # to their present delegate; the protected tree ordinance closed after.
        early = question(resolve(client, "city-general-1"), "q14")["receipt"]
        late = question(resolve(client, "district-1-special-2"), "q13")["receipt"]
        assert early["category"] == late["category"] == ENVIRONMENT
        assert early["chain"][1] != starting[ENVIRONMENT]
        assert late["chain"][1] == starting[ENVIRONMENT]

    def test_a_category_made_later_did_not_route_earlier_votes(
        self, client: TestClient
    ) -> None:
        # Sales tax rates was handed over after the first general ballot.
        receipt = question(resolve(client, "city-general-1"), "q05")["receipt"]
        assert "sales tax rates" not in {score["text"] for score in receipt["scores"]}
        later = question(resolve(client, CLOSED_BUDGET), "q04")["receipt"]
        assert later["category"] == "sales tax rates"


class TestCity:
    def city(self, client: TestClient) -> dict[str, Any]:
        response = client.get(CITY_URL)
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()
        return body

    def test_every_closed_question_is_listed_newest_paper_first(
        self, client: TestClient
    ) -> None:
        body = self.city(client)
        scenario = client.get(SCENARIO_URL).json()
        closed = [p for p in scenario["ballot_papers"] if p["status"] == "closed"]
        assert [paper["id"] for paper in body["papers"]] == [p["id"] for p in closed]
        assert len(body["questions"]) == sum(len(p["questions"]) for p in closed)
        assert body["totals"]["questions"] == len(body["questions"])
        days = [row["closed_days_ago"] for row in body["questions"]]
        assert days == sorted(days)

    def test_a_row_matches_the_resolved_paper(self, client: TestClient) -> None:
        row = next(
            r for r in self.city(client)["questions"] if r["question_id"] == "q11"
        )
        item = question(resolve(client, CLOSED_GENERAL), "q11")
        tally = item["delegated"]
        assert row["cast_delegated"] == tally["total_ballots"] - tally["abstentions"]
        assert row["cast_direct"] == (
            item["direct"]["total_ballots"] - item["direct"]["abstentions"]
        )
        assert row["winners"] == tally["winners"]
        assert row["winner_changed"] == item["winner_changed"]
        assert row["delegated_share"] == item["metrics"]["delegated_share"]
        assert row["representative_share"] == item["metrics"]["representative_share"]
        assert row["support"] == round(tally["counts"]["yes"] / row["cast_delegated"], 4)
        assert row["liquid_yes"] == tally["counts"]["yes"]
        assert row["direct_yes"] == item["direct"]["counts"]["yes"]
        baseline = item["representative_tally"]
        assert row["cast_representative"] == baseline["total_ballots"] - baseline["abstentions"]
        assert row["representative_yes"] == baseline["counts"]["yes"]
        assert row["representative_winners"] == baseline["winners"]

    def test_the_representative_comparison_only_runs_for_closed_questions(
        self, client: TestClient
    ) -> None:
        assert all(q["representative_tally"] is None for q in resolve(client)["questions"])
        original = resolve(client, CLOSED_GENERAL)
        edited = resolve(
            client, CLOSED_GENERAL, viewer_proxy=KEEPER, viewer_votes={"q11": ["no"]},
            threshold=0.99, tiebreak_seed=42,
        )
        assert edited == original

    def test_direct_votes_alone_and_district_fallback_are_different_baselines(
        self, client: TestClient
    ) -> None:
        rows = self.city(client)["questions"]
        assert sum(row["winner_changed"] for row in rows) == 7
        changed = [row for row in rows if row["winners"] != row["representative_winners"]]
        assert [row["question_id"] for row in changed] == ["q11"]
        frogs = changed[0]
        assert frogs["direct_winners"] == frogs["winners"] == ["no"]
        assert frogs["representative_winners"] == ["yes"]
        assert frogs["cast_representative"] == frogs["cast_delegated"] == 241
        assert (frogs["representative_yes"], frogs["liquid_yes"]) == (122, 120)
        assert sum(row["flipped_votes"] for row in rows) == 188
        assert sum(row["newly_cast"] for row in rows) == 29

    def test_only_yes_no_questions_have_a_yes_share(self, client: TestClient) -> None:
        for row in self.city(client)["questions"]:
            assert (row["support"] is None) == (row["ballot_type"] != "single_choice")

    def test_totals_and_papers_add_up(self, client: TestClient) -> None:
        body = self.city(client)
        rows, totals = body["questions"], body["totals"]
        assert totals["changed"] == sum(row["winner_changed"] for row in rows)
        assert totals["changed"] == sum(paper["changed"] for paper in body["papers"])
        issued = sum(row["voters"] for row in rows)
        assert totals["turnout_direct"] == round(
            sum(row["cast_direct"] for row in rows) / issued, 4
        )
        # Only real ballots count towards the direct-only comparison.
        # Each additional vote is counted exactly once, through one route.
        assert sum(row["cast_direct"] for row in rows) == 5601
        delegated = represented = 0
        for row in rows:
            via_delegate = round(row["delegated_share"] * row["voters"])
            via_rep = round(row["representative_share"] * row["voters"])
            assert row["delegated_count"] == via_delegate
            assert row["representative_count"] == via_rep
            assert row["newly_cast"] == row["cast_delegated"] - row["cast_representative"]
            assert row["flipped_votes"] + row["newly_cast"] <= via_delegate
            assert row["cast_delegated"] == row["cast_direct"] + via_delegate + via_rep
            delegated += via_delegate
            represented += via_rep
        assert totals["delegated_share"] == round(delegated / issued, 4)
        assert totals["representative_share"] == round(represented / issued, 4)
        assert totals["largest_share"] == max(row["largest_share"] for row in rows)

    def test_deciders_are_ranked_and_agree_with_their_profiles(
        self, client: TestClient
    ) -> None:
        deciders = self.city(client)["deciders"]
        counts = [entry["votes_decided"] for entry in deciders]
        assert counts == sorted(counts, reverse=True) and counts[-1] > 0
        top = deciders[0]
        stats = client.get(f"{PEOPLE_URL}/{top['person']}").json()["stats"]
        assert stats["votes_decided_for_others"] == top["votes_decided"]
        assert stats["largest_share"] == top["largest_share"]


class TestProfileChanges:
    def changes(self, client: TestClient, person: str) -> list[dict[str, Any]]:
        body: dict[str, Any] = client.get(f"{PEOPLE_URL}/{person}").json()
        found: list[dict[str, Any]] = body["changes"]
        return found

    def test_the_viewers_changes_include_their_own_and_those_made_to_them(
        self, client: TestClient
    ) -> None:
        changes = self.changes(client, VIEWER)
        days = [change["day"] for change in changes]
        assert days == sorted(days, reverse=True) and days[0] < 0
        own = [change for change in changes if change["delegator"] == VIEWER]
        scenario = client.get(SCENARIO_URL).json()
        assert len(own) == len(scenario["viewer_changes"])
        for change in changes:
            assert VIEWER in (change["delegator"], change["before"], change["after"])

    def test_a_delegate_sees_who_came_and_went(self, client: TestClient) -> None:
        # The viewer moved housing away from this person and the environment
        # to them on different days.
        moved_from = [
            change
            for change in self.changes(client, "d2-007")
            if change["delegator"] == VIEWER and change["before"] == "d2-007"
        ]
        assert [change["category"] for change in moved_from] == ["housing and land use"]


DRAFT = {
    "title": "Dog park at Cannery Yard",
    "summary": "Turns two acres of the Cannery Yard into a fenced off-leash dog park.",
    "jurisdiction": "district-2",
}


class TestTrace:
    def trace(self, client: TestClient, **body: Any) -> dict[str, Any]:
        response = client.post(TRACE_URL, json=body)
        assert response.status_code == 200, response.text
        result: dict[str, Any] = response.json()
        return result

    def test_a_curated_question_is_traced_from_recorded_judgments(
        self, client: TestClient
    ) -> None:
        body = self.trace(client, question_id="q10")  # Amazon amphibian habitat grant
        assert (body["source"], body["judged"]) == ("recorded", True)
        assert body["question"]["open"] is True
        assert body["question"]["jurisdiction"] == "city" and body["voters"] == 241
        scores = body["scores"]
        assert len(scores) == 50
        probabilities = [score["probability"] for score in scores]
        assert probabilities == sorted(probabilities, reverse=True)
        top = {score["text"] for score in scores[:4]}
        assert {ENVIRONMENT, FROGS} <= top
        frogs = next(score for score in scores if score["text"] == FROGS)
        # Even a strong router match has no automatic handoffs when the
        # category has no past questions of its own.
        assert frogs["inside"] and frogs["holders"] == 0 and not frogs["held_by_viewer"]
        assert post(client, RECOMMEND_URL, category=FROGS)["record"]["questions"] == 0

    def test_routing_accounts_for_every_vote(self, client: TestClient) -> None:
        # A manual choice still works for a topic that has no voting record.
        body = self.trace(
            client, question_id="q10", viewer_delegations=delegations((FROGS, OTHER_KEEPER))
        )
        routing = body["routing"]
        sent = sum(entry["votes"] for entry in routing["by_category"])
        kept = sum(entry["votes"] for entry in routing["kept"])
        assert sent + kept == body["voters"]
        outcomes = routing["outcomes"]
        counted = outcomes["direct"] + outcomes["delegate"] + outcomes["representative"]
        assert counted + outcomes["uncast"] == body["voters"]
        assert 0 < outcomes["delegate"] <= sent
        assert outcomes["direct"] + outcomes["delegate"] <= outcomes["without_chain_fallback"]
        assert outcomes["without_chain_fallback"] < counted
        metrics = routing["metrics"]
        assert outcomes["delegate"] == round(metrics["delegated_share"] * body["voters"])
        assert outcomes["representative"] == round(metrics["representative_share"] * body["voters"])
        sweep = {row["threshold"]: row for row in body["sweep"]}
        assert sent == round(sweep[routing["threshold"]]["delegated_share"] * body["voters"])
        assert sweep[routing["threshold"]]["reached_share"] == pytest.approx(
            outcomes["delegate"] / body["voters"], abs=1e-4
        )
        assert all(0 <= row["reached_share"] <= row["delegated_share"] for row in body["sweep"])
        assert {ENVIRONMENT, FROGS} <= {
            entry["category"] for entry in routing["by_category"]
        }
        resolvers = routing["resolvers"]
        assert [r["votes"] for r in resolvers] == sorted(
            (r["votes"] for r in resolvers), reverse=True
        )
        assert resolvers[0]["person"] == routing["metrics"]["largest_resolver"]
        assert resolvers[0]["share"] == routing["metrics"]["largest_share"]
        flows = routing["flows"]
        assert flows and all(flow["votes"] >= 1 for flow in flows)

    def test_it_agrees_with_resolving_the_open_paper(self, client: TestClient) -> None:
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        traced = self.trace(client, question_id="q10", viewer_delegations=starting)
        item = question(resolve(client, viewer_delegations=starting), "q10")
        assert traced["routing"]["metrics"] == item["metrics"]
        viewer, receipt = traced["routing"]["viewer"], item["receipt"]
        for key in (
            "outcome", "category", "set_aside", "chain", "resolver", "kept_because",
            "representative", "choice", "abstained",
        ):
            assert viewer[key] == receipt[key]

    def test_viewer_vote_overrides_delegation_throughout_the_sweep(
        self, client: TestClient
    ) -> None:
        links = delegations((TAXES, "d2-016"))
        traced = self.trace(
            client, question_id="q01", viewer_delegations=links, viewer_vote=["yes"]
        )
        viewer = traced["routing"]["viewer"]
        assert viewer["outcome"] == "direct_vote" and viewer["chain"] == [VIEWER]
        assert viewer["representative"] is None and viewer["office_voted"] is None
        step, = traced["routing"]["steps"]
        assert step["category"] is None and step["set_aside"] == []
        taxes = next(score for score in traced["scores"] if score["text"] == TAXES)
        assert step["topics"] == [
            {"category": taxes["category"], "probability": taxes["probability"]}
        ]
        for row in traced["sweep"]:
            resolved = resolve(
                client,
                viewer_delegations=links,
                viewer_votes={"q01": ["yes"]},
                threshold=row["threshold"],
            )
            metrics = question(resolved, "q01")["metrics"]
            assert row["reached_share"] == metrics["delegated_share"]
            assert row["largest_share"] == metrics["largest_share"]
            assert row["largest_resolver"] == metrics["largest_resolver"]

    def test_a_silent_delegate_can_pass_the_vote_on(self, client: TestClient) -> None:
        stops = presets(client)["delegate-stops-voting"]
        links = delegations((TAXES, stops["silent"]))
        traced = self.trace(
            client, question_id="q01", viewer_delegations=links, preset=stops["id"]
        )
        result = resolve(client, viewer_delegations=links, preset=stops["id"])
        item = question(result, "q01")
        assert item["receipt"]["chain"] == [VIEWER, stops["silent"], "d2-068"]
        assert traced["routing"]["viewer"]["chain"] == item["receipt"]["chain"]
        assert traced["routing"]["metrics"] == item["metrics"]
        mine, silent, voter = traced["routing"]["steps"]
        assert mine["category"] == TAXES and silent["category"] is not None
        assert voter["category"] is None
        assert [step["person"] for step in (mine, silent, voter)] == item["receipt"]["chain"]

    def test_a_silent_chain_uses_the_voters_own_representative(
        self, client: TestClient
    ) -> None:
        traced = self.trace(client, question_id="q01", viewer_proxy=KEEPER)
        viewer = traced["routing"]["viewer"]
        elected = post(client, SCORECARD_URL, delegations=[])["election"]["elected"]
        assert viewer["chain"] == [VIEWER, KEEPER]
        item = question(resolve(client, viewer_proxy=KEEPER), "q01")
        assert viewer["representative"] == elected == item["receipt"]["representative"]
        assert viewer["office_voted"] and viewer["choice"] == item["receipt"]["choice"]
        assert traced["routing"]["outcomes"]["uncast"] == item["delegated"]["abstentions"]
        assert viewer["loop"] is None
        assert all(row["reached_share"] < row["delegated_share"] for row in traced["sweep"])

    def test_a_closed_question_is_routed_through_todays_network(
        self, client: TestClient
    ) -> None:
        # The viewer handed sales tax rates over after this question closed.
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        viewer = self.trace(client, question_id="q05", viewer_delegations=starting)[
            "routing"
        ]["viewer"]
        assert viewer["outcome"] == "delegated" and viewer["category"] == TAXES
        # The viewer's comparison ballot does not override the current network.
        frogs = self.trace(client, question_id="q11", viewer_delegations=starting)
        assert frogs["question"]["open"] is False
        route = frogs["routing"]["viewer"]
        assert route["chain"] == [VIEWER, "d2-054"]
        assert route["category"] == FROGS and route["set_aside"] == [ENVIRONMENT]
        strict = self.trace(client, question_id="q11", viewer_delegations=starting, threshold=0.85)
        route = strict["routing"]["viewer"]
        assert route["category"] == ENVIRONMENT and route["set_aside"] == []

    def test_each_threshold_includes_the_same_trace_as_a_separate_request(
        self, client: TestClient
    ) -> None:
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        frogs = self.trace(client, question_id="q11", viewer_delegations=starting)
        scores = {score["category"]: score for score in frogs["scores"]}
        for row in frogs["sweep"]:
            route = row["routing"]
            assert route == self.trace(
                client, question_id="q11", viewer_delegations=starting, threshold=row["threshold"]
            )["routing"]
            assert [step["person"] for step in route["steps"]] == route["viewer"]["chain"]
            first = route["steps"][0]
            assert first["category"] == route["viewer"]["category"]
            assert first["set_aside"] == route["viewer"]["set_aside"]
            assert {topic["category"] for topic in first["topics"]} == {
                key for key, score in scores.items() if score["held_by_viewer"]
            }
            for step in route["steps"]:
                for topic in step["topics"]:
                    assert scores[topic["category"]]["probability"] == topic["probability"]
        sweep = {row["threshold"]: row["routing"] for row in frogs["sweep"]}
        assert sweep[0.7]["viewer"]["choice"] == ["yes"]
        assert sweep[0.7]["steps"][0]["set_aside"] == [ENVIRONMENT]
        assert sweep[0.85]["viewer"]["representative"] is not None
        assert sweep[0.85]["viewer"]["choice"] == ["no"]

    def test_raising_the_threshold_never_delegates_more(
        self, client: TestClient
    ) -> None:
        # The fire station matches several categories at different thresholds.
        sweep = self.trace(client, question_id="q41")["sweep"]
        assert [row["threshold"] for row in sweep] == [
            0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95
        ]
        shares = [row["delegated_share"] for row in sweep]
        assert shares == sorted(shares, reverse=True) and shares[0] > shares[-1]
        body = self.trace(client, question_id="q41", threshold=0.9)
        assert body["routing"]["threshold"] == 0.9
        assert body["routing"]["metrics"]["delegated_share"] == sweep[8]["reached_share"]

    def test_a_question_matching_no_categories_has_no_delegate_ballots(
        self, client: TestClient
    ) -> None:
        starting = client.get(SCENARIO_URL).json()["viewer_delegations"]
        routing = self.trace(client, question_id="q68", viewer_delegations=starting)["routing"]
        assert routing["by_category"] == [] and routing["flows"] == []
        assert {r["person"] for r in routing["resolvers"]} == {"d1-061", "d2-014", "d3-004"}
        assert sum(entry["votes"] for entry in routing["kept"]) == 241
        assert routing["outcomes"]["delegate"] == 0
        assert routing["outcomes"]["representative"] == 201
        assert routing["outcomes"]["without_chain_fallback"] == 241
        assert routing["viewer"]["category"] is None
        assert routing["viewer"]["representative"] is not None

    def test_a_ballot_not_issued_to_the_viewer_has_no_viewer_route(
        self, client: TestClient
    ) -> None:
        body = self.trace(client, question_id="q34")  # Harbor only
        assert body["voters"] == 80 and body["routing"]["viewer"] is None
        assert body["routing"]["steps"] == []
        assert all(row["routing"]["steps"] == [] for row in body["sweep"])

    def test_a_draft_without_the_model_is_unjudged_and_nobody_delegates(
        self, client: TestClient
    ) -> None:
        body = self.trace(client, **DRAFT)
        assert (body["source"], body["judged"]) == ("unavailable", False)
        assert body["question"]["id"] is None and body["voters"] == 80
        assert body["question"]["open"] is None and body["routing"]["outcomes"] is None
        assert all(score["probability"] is None for score in body["scores"])
        assert body["routing"]["metrics"]["delegated_share"] == 0

    def test_a_draft_is_judged_once_and_then_replayed(self, client: TestClient) -> None:
        source = ScriptedSource({"draft": 0.9})
        use_source(source)
        first = self.trace(client, **DRAFT)
        assert (first["source"], first["judged"]) == ("fetched", True)
        assert first["routing"]["metrics"]["delegated_share"] > 0
        assert all(k["reason"] != "direct_vote" for k in first["routing"]["kept"])
        again = self.trace(client, **DRAFT)
        assert again["source"] == "recorded" and source.judge_calls == 1
        assert again["routing"] == first["routing"]
        # Other wording is another question.
        self.trace(client, **{**DRAFT, "title": "Dog park at the Cannery Yard"})
        assert source.judge_calls == 2

    def test_a_draft_is_judged_against_the_viewers_written_category_too(
        self, client: TestClient
    ) -> None:
        use_source(ScriptedSource({"draft": 0.9}))
        body = self.trace(
            client,
            **{**DRAFT, "jurisdiction": "district-1"},
            viewer_delegations=delegations((WRITTEN, KEEPER)),
        )
        written = next(score for score in body["scores"] if score["text"] == WRITTEN)
        assert written["held_by_viewer"] and written["probability"] == 0.9
        assert body["routing"]["viewer"]["resolver"] == KEEPER
        assert body["routing"]["viewer"]["representative"] is None
        assert body["routing"]["viewer"]["office_voted"] is None

    def test_drafts_stop_at_the_days_allowance(self, tmp_path: Path) -> None:
        capped = service.RuntimeStores(
            judgments=JudgmentStore(tmp_path / "judgments.jsonl"),
            nesting=NestingStore(tmp_path / "nesting.jsonl"),
            usage=tmp_path / "usage.json",
            daily_measure_cap=1,
        )
        source = ScriptedSource({"draft": 0.9})
        app.dependency_overrides[service.default_stores] = lambda: capped
        app.dependency_overrides[service.default_source] = lambda: source
        try:
            client = TestClient(app)
            assert self.trace(client, **DRAFT)["source"] == "fetched"
            other = self.trace(client, **{**DRAFT, "title": "A second draft measure"})
            assert (other["source"], other["judged"]) == ("limited", False)
            assert source.judge_calls == 1
            # What is already recorded still replays, and categories have their own count.
            assert self.trace(client, **DRAFT)["source"] == "recorded"
            assert service._allowance_left(capped, "categories")
        finally:
            app.dependency_overrides.clear()

    def test_draft_threshold_changes_reuse_one_judgment_batch(self, client: TestClient) -> None:
        source = ScriptedSource({"draft": 0.8})
        use_source(source)
        body = self.trace(
            client, **{**DRAFT, "jurisdiction": "city"},
            viewer_delegations=delegations((TAXES, KEEPER)),
        )
        sweep = {row["threshold"]: row["routing"] for row in body["sweep"]}
        assert source.judge_calls == 1
        assert sweep[0.8]["viewer"]["chain"] == [VIEWER, KEEPER]
        assert sweep[0.85]["viewer"]["chain"] == [VIEWER]
        assert all(route["outcomes"] is None for route in sweep.values())
        assert all(route["viewer"]["choice"] is None for route in sweep.values())

    def test_draft_payment_failure_stops_before_the_next_batch(self, client: TestClient) -> None:
        class OutOfCredit(ScriptedSource):
            def judge(
                self, question: Question, categories: Sequence[Category]
            ) -> Mapping[CategoryId, SourceAnswer]:
                self.judge_calls += 1
                raise JudgmentUnavailable("HTTP 402")

        source = OutOfCredit({})
        use_source(source)
        body = self.trace(
            client, **{**DRAFT, "jurisdiction": "city"},
            viewer_delegations=delegations((WRITTEN, KEEPER)),
        )
        # The viewer's custom topic would require a second batch.
        assert len(body["scores"]) == 51 and source.judge_calls == 1
        assert body["source"] == "unavailable" and not body["judged"]
        assert body["failures"] == ["draft: HTTP 402"]
        assert body["routing"]["steps"][0]["topics"][0]["probability"] is None

    def test_a_failing_model_is_reported(self, client: TestClient) -> None:
        use_source(ScriptedSource({}, fail=True))
        body = self.trace(client, **DRAFT)
        assert body["source"] == "unavailable" and body["failures"]

    @pytest.mark.parametrize(
        "body",
        [
            {},
            {"question_id": "q99"},
            {"question_id": "q01", "viewer_vote": ["maybe"]},
            {"question_id": "q01", "preset": "unknown"},
            {"question_id": "q10", "title": "Both a question and a draft"},
            {"title": "No summary or place"},
            {**DRAFT, "jurisdiction": "district-9"},
            {**DRAFT, "summary": "Short"},
        ],
    )
    def test_malformed_requests_are_refused(
        self, client: TestClient, body: dict[str, Any]
    ) -> None:
        assert client.post(TRACE_URL, json=body).status_code == 422


class TestBacktest:
    """Replaying the closed questions under a change to the viewer's delegations."""

    PARKS = {"category": "parks and recreation", "delegate": "d1-076"}

    def start(self, client: TestClient) -> list[dict[str, str]]:
        starting: list[dict[str, str]] = client.get(SCENARIO_URL).json()[
            "viewer_delegations"
        ]
        return starting

    def backtest(
        self,
        client: TestClient,
        before: list[dict[str, str]],
        after: list[dict[str, str]],
        **extra: Any,
    ) -> dict[str, Any]:
        response = client.post(
            BACKTEST_URL, json={"before": before, "after": after, **extra}
        )
        assert response.status_code == 200, response.text
        result: dict[str, Any] = response.json()
        return result

    def test_no_change_changes_nothing(self, client: TestClient) -> None:
        start = self.start(client)
        body = self.backtest(client, start, start)
        assert body["changed"] == []
        assert body["before"] == body["after"]
        assert body["unjudged_categories"] == []
        # Same skipped questions as the scorecard, excluding the 22 direct votes.
        assert body["questions"] == 18
        assert 0 < body["before"]["delegated"] < body["questions"]

    def test_replay_preserves_reciprocal_delegations(self, client: TestClient) -> None:
        # The same two residents already sent library questions to us on q59.
        # One voted and the other did not. The historical network keeps both links.
        for other, reason, representative in [
            ("d2-001", "loop", "d1-061"), ("d1-062", "direct_vote", None)
        ]:
            links = delegations(("public libraries", other))
            changes = self.backtest(client, [], links)
            for group, qid in [("open_changes", "q60"), ("changed", "q59")]:
                side = next(q["after"] for q in changes[group] if q["question_id"] == qid)
                assert side["category"] == "public libraries"
                assert side["chain"] == [VIEWER, other] + ([VIEWER] if representative else [])
                assert side["kept_because"] == reason
                assert side["representative"] == representative

    def test_replay_stops_at_the_first_recorded_ballot(self, client: TestClient) -> None:
        # On later school start times the initial delegate voted Yes, while
        # the person they would otherwise pass the vote to did not vote.
        body = self.backtest(client, [], self.start(client))
        replay = next(q for q in body["changed"] if q["question_id"] == "q23")
        receipt = question(resolve(client, replay["ballot_paper"]), "q23")["receipt"]
        assert receipt["chain"] == [VIEWER, "d1-078"]
        assert replay["after"]["resolver"] == receipt["resolver"] == "d1-078"
        assert replay["after"]["choice"] == receipt["choice"] == ["yes"]

    def test_preview_uses_the_same_chain_as_the_open_vote(self, client: TestClient) -> None:
        before = self.start(client)
        after = [
            {"category": FROGS, "delegate": "d1-006"} if item["category"] == FROGS else item
            for item in before
        ]
        result = self.backtest(client, before, after)
        change = next(row for row in result["open_changes"] if row["question_id"] == "q10")
        for side, links in (("before", before), ("after", after)):
            receipt = question(resolve(client, viewer_delegations=links), "q10")["receipt"]
            for key in (
                "outcome", "category", "set_aside", "chain", "resolver", "kept_because",
                "representative", "choice",
            ):
                assert change[side][key] == receipt[key]
        assert change["after"]["chain"] == [VIEWER, "d1-006", "d2-036"]
        assert change["after"]["kept_because"] == "direct_vote"

        overridden = self.backtest(client, before, after, viewer_direct=["q10"])
        assert all(row["question_id"] != "q10" for row in overridden["open_changes"])
        assert overridden["changed"] == result["changed"]

    def test_preview_follows_the_selected_turnout_preset(self, client: TestClient) -> None:
        stops = presets(client)["delegate-stops-voting"]
        after = delegations((TAXES, stops["silent"]))
        result = self.backtest(client, [], after, preset=stops["id"])
        change = next(row for row in result["open_changes"] if row["question_id"] == "q01")
        assert change["after"]["chain"] == [VIEWER, stops["silent"], "d2-068"]

    def test_each_summary_adds_up(self, client: TestClient) -> None:
        start = self.start(client)
        body = self.backtest(client, [], start)
        card = post(client, SCORECARD_URL, delegations=start)
        rows = {row["arrangement"]: row for row in card["rows"]}
        assert body["questions"] == card["skipped"]
        for side, row in ((body["before"], rows["representative"]), (body["after"], rows["own"])):
            assert side["delegated"] + side["representative"] + side["not_voted"] == card["skipped"]
            assert side["agreed"] == row["matched"]
            assert side["disagreed"] == row["contrary"]
            assert side["not_voted"] == row["not_cast"]
            assert side["representative"] + side["not_voted"] == row["via_representative"]
        assert body["before"]["delegated"] == 0

    def test_adding_a_category_moves_only_the_questions_about_it(
        self, client: TestClient
    ) -> None:
        start = self.start(client)
        body = self.backtest(client, start, [*start, self.PARKS])
        assert body["changed"]
        for item in body["changed"]:
            assert item["after"]["category"] == self.PARKS["category"]
            assert item["after"]["resolver"] != VIEWER
        levy = next(q for q in body["changed"] if q["question_id"] == "q56")
        # It left under taxes before; the narrower match now takes it
        assert levy["before"]["category"] == TAXES
        assert levy["title"] == "Parks levy renewal"
        assert levy["closed_days_ago"] > 0

    def test_removing_everything_returns_skips_to_the_representative(
        self, client: TestClient
    ) -> None:
        start = self.start(client)
        body = self.backtest(client, start, [])
        assert body["after"] == {
            "delegated": 0,
            "representative": 17,
            "agreed": 8,
            "disagreed": 9,
            "not_voted": 1,
        }
        assert len(body["changed"]) > body["before"]["delegated"]
        for item in body["changed"]:
            after = item["after"]
            assert after["resolver"] == VIEWER
            assert after["category"] is None
            assert after["representative"] == "d1-061"
            assert (after["choice"] is None) == (after["agrees"] is None)

    def test_agreement_compares_the_resolvers_recorded_choice(
        self, client: TestClient
    ) -> None:
        body = self.backtest(client, [], self.start(client))
        for item in body["changed"]:
            after = item["after"]
            if after["choice"] is None:
                assert after["agrees"] is None
            else:
                assert after["agrees"] == (after["choice"] == item["own_choice"])
        days = [item["closed_days_ago"] for item in body["changed"]]
        assert days == sorted(days)  # most recent first

    def test_it_matches_the_record_since_the_account_last_changed(
        self, client: TestClient
    ) -> None:
        # The account's last change was 45 days ago, so papers closed since
        # then were resolved with the delegations it has today.
        body = self.backtest(client, [], self.start(client))
        replayed = {
            item["question_id"]: item["after"]
            for item in body["changed"]
            if item["closed_days_ago"] < 45
        }
        history = client.get(f"{PEOPLE_URL}/{VIEWER}").json()["history"]
        recorded = {
            entry["question_id"]: entry
            for entry in history
            if entry["closed_days_ago"] < 45 and len(entry["chain"]) > 1
        }
        assert replayed.keys() == recorded.keys() == {"q53"}
        for question_id, entry in recorded.items():
            route = replayed[question_id]
            receipt = question(resolve(client, entry["ballot_paper"]), question_id)["receipt"]
            # The route ended at the delegate. Their silence meant the
            # representative supplied the ballot in both replay and history.
            assert route["resolver"] == receipt["resolver"] == entry["chain"][-1]
            assert route["category"] == receipt["category"]
            assert route["representative"] == receipt["representative"] == entry["resolver"]
            assert route["choice"] == receipt["choice"] == entry["choice"]

    def test_a_category_never_judged_against_the_past_is_named(
        self, client: TestClient
    ) -> None:
        start = self.start(client)
        written = {"category": WRITTEN, "delegate": KEEPER}
        body = self.backtest(client, start, [*start, written])
        assert body["unjudged_categories"] == [WRITTEN]
        # Missing judgments must never send a ballot to an unverified delegate.
        assert body["after"]["delegated"] == 0

    def test_a_stricter_threshold_delegates_less(self, client: TestClient) -> None:
        start = self.start(client)
        loose = self.backtest(client, [], start, threshold=0.5)
        strict = self.backtest(client, [], start, threshold=0.95)
        assert loose["after"]["delegated"] > strict["after"]["delegated"]
        assert strict["threshold"] == 0.95

    @pytest.mark.parametrize(
        "after",
        [
            [{"category": TAXES, "delegate": "nobody"}],
            [{"category": TAXES, "delegate": VIEWER}],
            [
                {"category": TAXES, "delegate": KEEPER},
                {"category": TAXES, "delegate": OTHER_KEEPER},
            ],
            [{"category": f"topic {n}", "delegate": KEEPER} for n in range(13)],
        ],
    )
    def test_invalid_delegations_are_rejected(
        self, client: TestClient, after: list[dict[str, str]]
    ) -> None:
        response = client.post(BACKTEST_URL, json={"before": [], "after": after})
        assert response.status_code == 422
        assert "detail" in response.json()


class TestCityMap:
    """Where people live, and one closed question resident by resident."""

    BAR_HOURS = "q65"  # Extended bar hours on Foundry Row, Eastgate
    FIRE_STATION = "q41"  # Front Street, Harbor

    def vote(self, client: TestClient, question_id: str) -> dict[str, Any]:
        response = client.get(f"{CITY_URL}/votes/{question_id}")
        assert response.status_code == 200, response.text
        result: dict[str, Any] = response.json()
        return result

    def test_districts_have_areas_and_residents_live_inside_theirs(
        self, client: TestClient
    ) -> None:
        body = client.get(SCENARIO_URL).json()
        areas = {place["id"]: place["area"] for place in body["jurisdictions"]}
        assert areas["city"] is None
        assert areas["district-1"] == [0.0, 0.5, 1.0, 1.0]
        assert areas["district-2"] == [0.0, 0.0, 0.55, 0.5]
        assert areas["district-3"] == [0.55, 0.0, 1.0, 0.5]
        housed = 0
        for person in body["persons"]:
            if person["home"] is None:
                assert person["location"] is None
                continue
            x0, y0, x1, y1 = areas[person["home"]]
            x, y = person["location"]
            assert x0 <= x <= x1 and y0 <= y <= y1
            housed += 1
        assert housed == 241

    def test_everyone_issued_the_question_is_listed_once(
        self, client: TestClient
    ) -> None:
        body = self.vote(client, self.BAR_HOURS)
        assert (body["jurisdiction"], body["ballot_type"]) == (
            "district-3",
            "single_choice",
        )
        people = [resident["person"] for resident in body["residents"]]
        assert len(people) == len(set(people)) == 80
        assert all(person.startswith("d3-") for person in people)
        assert body["closed_days_ago"] > 0

    def test_how_a_vote_went_fits_who_decided_it(self, client: TestClient) -> None:
        body = self.vote(client, self.BAR_HOURS)
        seen = set()
        for resident in body["residents"]:
            seen.add(resident["how"])
            if resident["how"] == "delegated":
                assert resident["resolver"] != resident["person"]
            elif resident["how"] == "representative":
                assert resident["resolver"] == "d3-004"
                assert resident["choice"] == ["no"]
            else:
                assert resident["resolver"] == resident["person"]
            assert resident["choice"] is not None
        assert seen == {"voted", "delegated", "representative"}

    def test_district_counts_match_the_citys_count(self, client: TestClient) -> None:
        body = self.vote(client, self.BAR_HOURS)
        row = next(
            q
            for q in client.get(CITY_URL).json()["questions"]
            if q["question_id"] == self.BAR_HOURS
        )
        (district,) = body["districts"]
        assert district["jurisdiction"] == "district-3"
        assert district["voters"] == row["voters"] == 80
        assert district["counted"] == row["cast_delegated"]
        assert sum(district["by_option"].values()) == district["counted"]
        counted = [r for r in body["residents"] if r["choice"] is not None]
        assert len(counted) == district["counted"]
        assert body["winners"] == row["winners"]

    def test_a_yes_or_no_measure_has_one_site_named_after_it(
        self, client: TestClient
    ) -> None:
        body = self.vote(client, self.BAR_HOURS)
        assert body["sites"] == [
            {"option": "yes", "name": body["title"], "location": [0.75, 0.3]}
        ]
        assert 0 < body["reach"] < 1

    def test_fire_station_has_one_proposed_site(self, client: TestClient) -> None:
        body = self.vote(client, self.FIRE_STATION)
        assert body["ballot_type"] == "single_choice"
        assert body["sites"] == [
            {"option": "yes", "name": body["title"], "location": [0.15, 0.35]}
        ]
        for resident in body["residents"]:
            assert resident["choice"] in (None, ["yes"], ["no"])
        (district,) = body["districts"]
        assert sum(district["by_option"].values()) == district["counted"]

    def test_a_citywide_question_has_every_district_and_no_site(
        self, client: TestClient
    ) -> None:
        body = self.vote(client, "q56")  # Parks levy renewal
        assert body["sites"] == [] and body["jurisdiction"] == "city"
        assert [d["jurisdiction"] for d in body["districts"]] == [
            "district-1",
            "district-2",
            "district-3",
        ]
        assert sum(d["voters"] for d in body["districts"]) == len(body["residents"]) == 241

    def test_it_agrees_with_a_residents_profile(self, client: TestClient) -> None:
        body = self.vote(client, self.FIRE_STATION)
        by_person = {resident["person"]: resident for resident in body["residents"]}
        history = client.get(f"{PEOPLE_URL}/d2-022").json()["history"]
        entry = next(e for e in history if e["question_id"] == self.FIRE_STATION)
        resident = by_person["d2-022"]
        assert resident["how"] == entry["how"]
        assert resident["resolver"] == entry["resolver"]
        assert resident["choice"] == entry["choice"]

    def test_map_matches_each_tally_and_the_original_voters_office_ballot(
        self, client: TestClient
    ) -> None:
        city = client.get(CITY_URL).json()
        homes = {p["id"]: p["home"] for p in client.get(SCENARIO_URL).json()["persons"]}
        representatives: dict[str, str] = {}
        office = {}
        officeholders = {
            d["person"] for q in city["questions"] for d in q["decisions"]
            if d["representative"]
        }
        for person in officeholders:
            profile = client.get(f"{PEOPLE_URL}/{person}").json()
            representatives[profile["representative_for"]] = person
            for entry in profile["history"]:
                office[person, entry["question_id"]] = entry["office_choice"]

        for row in city["questions"]:
            qid = row["question_id"]
            voters = self.vote(client, qid)["residents"]
            weights: Counter[str] = Counter()
            flipped = new = delegated_yes = rep_yes = 0
            for voter in voters:
                person, choice = voter["person"], voter["choice"]
                if voter["how"] == "voted":
                    decider, expected = person, choice
                else:
                    decider = representatives[homes[person]]
                    expected = office[decider, qid]
                assert voter["representative_choice"] == expected
                if expected:
                    weights[decider] += 1
                    rep_yes += int(expected == ["yes"])
                    flipped += int(choice != expected)
                else:
                    new += int(choice is not None)
                delegated_yes += int(voter["how"] == "delegated" and choice == ["yes"])
            assert (row["flipped_votes"], row["newly_cast"]) == (flipped, new)
            assert row["representative_yes"] == rep_yes
            assert row["cast_representative"] == sum(weights.values())
            assert row["delegated_yes"] == delegated_yes
            assert row["direct_largest_share"] == round(1 / len(voters), 4)
            peak = max(weights.values()) / len(voters)
            assert row["representative_largest_share"] == round(peak, 4)

    def test_counts_for_others_exclude_the_officeholders_own_votes(
        self, client: TestClient
    ) -> None:
        city = client.get(CITY_URL).json()
        by_id = {q["question_id"]: q for q in city["questions"]}
        for qid in ("q49", "q11"):
            supplied = Counter(
                (v["resolver"], v["how"]) for v in self.vote(client, qid)["residents"]
                if v["choice"] is not None and v["person"] != v["resolver"]
            )
            decisions = by_id[qid]["decisions"]
            assert len(decisions) == len({person for person, _ in supplied})
            for entry in decisions:
                for role in ("delegated", "representative"):
                    assert entry[role] == supplied[entry["person"], role]
        # One representative's own vote fell through to their office ballot.
        assert sum(d["representative"] for d in by_id["q49"]["decisions"]) == 76
        assert by_id["q49"]["representative_count"] == 77
        # This person also voted as a voluntary delegate on the same measure.
        ula = next(d for d in by_id["q11"]["decisions"] if d["person"] == "d2-014")
        assert (ula["delegated"], ula["representative"]) == (1, 23)

    @pytest.mark.parametrize("question_id", ["q60", "nope"])  # open, unknown
    def test_only_closed_questions_have_one(
        self, client: TestClient, question_id: str
    ) -> None:
        response = client.get(f"{CITY_URL}/votes/{question_id}")
        assert response.status_code == 422
        assert "closed question" in response.json()["detail"]


def post(client: TestClient, url: str, **body: Any) -> dict[str, Any]:
    response = client.post(url, json=body)
    assert response.status_code == 200, response.text
    result: dict[str, Any] = response.json()
    return result


def presets(client: TestClient) -> dict[str, dict[str, Any]]:
    return {entry["id"]: entry for entry in client.get(SCENARIO_URL).json()["presets"]}


class TestPresets:
    """Starting states that each show one break (delegation/presets.py)."""

    def test_all_three_are_offered(self, client: TestClient) -> None:
        assert set(presets(client)) == set(PRESETS)

    def test_the_silent_delegate_is_one_of_the_viewers(self, client: TestClient) -> None:
        scenario = client.get(SCENARIO_URL).json()
        stops = presets(client)["delegate-stops-voting"]
        assert stops["delegations"] == scenario["viewer_delegations"]
        assert stops["silent"] in {d["delegate"] for d in scenario["viewer_delegations"]}
        # These routes still end with the silent delegate before fallback.
        assert (stops["silent_yours"], stops["silent_others"]) == (3, 15)

    def test_the_silent_delegate_casts_nothing_on_open_papers(
        self, client: TestClient
    ) -> None:
        stops = presets(client)["delegate-stops-voting"]
        silent = stops["silent"]
        held = 0
        for paper in (GENERAL, ADVISORY):
            usual = resolve(client, paper, viewer_delegations=stops["delegations"])
            quiet = resolve(
                client, paper, viewer_delegations=stops["delegations"], preset=stops["id"]
            )
            for before, after in zip(usual["questions"], quiet["questions"], strict=True):
                assert after["cast_so_far"] <= before["cast_so_far"]
                receipt = after["receipt"]
                if receipt and receipt["resolver"] == silent:
                    held += 1
                    assert receipt["representative"] == "d1-061"
                    assert receipt["choice"] is not None
                    assert receipt["resolver_votes_in_days"] is None
        assert held == stops["silent_yours"]

    def test_a_closed_paper_is_the_same_under_a_preset(self, client: TestClient) -> None:
        usual = resolve(client, CLOSED_GENERAL)
        assert resolve(client, CLOSED_GENERAL, preset="delegate-stops-voting") == usual

    def test_never_voted_starts_with_no_delegations(self, client: TestClient) -> None:
        never = presets(client)["never-voted"]
        assert never["delegations"] == [] and never["record"] is False

    def test_the_loop_comes_back_to_the_viewer(self, client: TestClient) -> None:
        loop = presets(client)["loop-back"]
        found = loop["loop"]
        assert found["loop"][0] == VIEWER and len(found["loop"]) >= 2
        assert len(found["categories"]) == len(found["loop"])
        assert found["categories"] == ["public libraries", "public libraries"]
        result = question(
            resolve(
                client,
                found["ballot_paper"],
                viewer_delegations=loop["delegations"],
                preset=loop["id"],
            ),
            found["question_id"],
        )
        receipt = result["receipt"]
        assert receipt["resolver"] == VIEWER
        assert receipt["kept_because"] == KeepReason.LOOP.value
        assert receipt["representative"] == "d1-061"
        assert receipt["choice"] == ["no"]
        assert set(receipt["loop"]) == set(found["loop"])
        assert any(
            set(members) == set(found["loop"]) for members in result["metrics"]["loops"]
        )
        # With the usual starting delegations the question leaves the viewer
        start = client.get(SCENARIO_URL).json()["viewer_delegations"]
        usual = question(
            resolve(client, found["ballot_paper"], viewer_delegations=start),
            found["question_id"],
        )
        assert usual["receipt"]["resolver"] != VIEWER

    def test_an_unknown_preset_is_refused(self, client: TestClient) -> None:
        response = client.post(RESOLVE_URL, json={"ballot_paper": GENERAL, "preset": "x"})
        assert response.status_code == 422


class TestViewerRecord:
    def test_the_viewer_voted_on_every_past_question_issued(
        self, client: TestClient
    ) -> None:
        past = client.get(f"{PEOPLE_URL}/{VIEWER}").json()["past"]
        assert past and all(entry["voted"] for entry in past)
        jurisdictions = {entry["jurisdiction"] for entry in past}
        assert jurisdictions == {"city", "district-1"}

    def test_never_voted_keeps_the_questions_and_drops_the_votes(
        self, client: TestClient
    ) -> None:
        usual = client.get(f"{PEOPLE_URL}/{VIEWER}").json()["past"]
        never = client.get(f"{PEOPLE_URL}/{VIEWER}?preset=never-voted").json()["past"]
        assert [e["question_id"] for e in never] == [e["question_id"] for e in usual]
        assert not any(entry["voted"] for entry in never)

    def test_a_residents_past_ignores_the_preset(self, client: TestClient) -> None:
        url = f"{PEOPLE_URL}/{KEEPER}"
        assert client.get(url).json() == client.get(f"{url}?preset=never-voted").json()


class TestRecommendations:
    def test_rank_by_corrected_delivery_against_the_elected_representative(
        self, client: TestClient
    ) -> None:
        body = post(client, RECOMMEND_URL, category=TRANSPORT, limit=10)
        record = body["record"]
        assert record["topic"] == TRANSPORT and record["your_votes"] > 0
        rep = body["representative"]
        assert rep["person"] == body["elected"]
        assert rep["votes"] == record["your_votes"] and rep["agreed"] == rep["delivered"]
        matches = body["matches"]
        assert len(matches) == 10
        estimates = [m["estimate"] for m in matches]
        assert estimates == sorted(estimates, reverse=True)
        for match in matches:
            assert match["votes"] == record["your_votes"]
            assert 0 <= match["agreed"] <= match["cast"] <= match["votes"]
            assert 0 <= match["delivered"] - match["agreed"] <= match["votes"] - match["cast"]
            assert 0 <= match["estimate"] <= 1
            assert match["clears"] == (match["estimate"] > rep["estimate"])
            assert match["person"] not in {VIEWER, body["elected"]}
            assert not match["person"].startswith("out-")
        assert body["recommended"] == (matches[0]["person"] if matches[0]["clears"] else None)

    def test_a_topic_with_no_questions_cannot_borrow_a_broader_record(
        self, client: TestClient
    ) -> None:
        body = post(client, RECOMMEND_URL, category=BIKE_LANES)
        assert body["record"] == {"topic": BIKE_LANES, "questions": 0, "your_votes": 0}
        assert body["matches"] == [] and body["recommended"] is None

    def test_perfect_but_short_record_can_lose_after_correction(
        self, client: TestClient
    ) -> None:
        body = post(client, RECOMMEND_URL, category="public libraries")
        best, rep = body["matches"][0], body["representative"]
        assert best["delivered"] == best["votes"] == 2
        assert rep["delivered"] == 1
        assert best["estimate"] < rep["estimate"]
        assert not best["clears"] and body["recommended"] is None

    def test_the_representative_can_be_inspected_without_a_candidate_rank(
        self, client: TestClient
    ) -> None:
        elected = post(client, SCORECARD_URL, delegations=[])["election"]["elected"]
        body = post(client, RECOMMEND_URL, category=None, person=elected)
        assert body["chosen"] == body["representative"] and body["chosen_rank"] is None
        assert body["chosen"]["person"] == elected and not body["chosen"]["clears"]

    def test_the_chosen_person_is_reported_wherever_they_rank(
        self, client: TestClient
    ) -> None:
        full = post(client, RECOMMEND_URL, category=TRANSPORT, limit=20)["matches"]
        last = full[-1]
        body = post(client, RECOMMEND_URL, category=TRANSPORT, person=last["person"], limit=3)
        assert body["chosen"] == last and body["chosen_rank"] == last["rank"]
        assert body["ballots"] == [] and body["comparison"] is None
        outsider = post(client, RECOMMEND_URL, category=TRANSPORT, person="out-01")
        assert outsider["chosen"] is None and outsider["chosen_rank"] is None

    def test_full_ranking_keeps_exact_ties_together_even_across_limits(
        self, client: TestClient
    ) -> None:
        category = "public schools and education"
        body = post(client, RECOMMEND_URL, category=category, limit=500)
        matches = body["matches"]
        assert len(matches) > 20
        assert [(m["rank"], m["tied"], m["cast"]) for m in matches[:3]] == [
            (1, 3, 15), (1, 3, 12), (1, 3, 9),
        ]
        assert matches[3]["rank"] == 4
        assert body["recommended"] == matches[0]["person"]
        for first, second in zip(matches, matches[1:]):
            if first["estimate"] == second["estimate"]:
                assert first["cast"] >= second["cast"]
                assert first["rank"] == second["rank"]
                assert first["tied"] == second["tied"]
            else:
                assert first["estimate"] > second["estimate"]
                assert second["rank"] == first["rank"] + first["tied"]
        small = post(client, RECOMMEND_URL, category=category, limit=1, person=matches[2]["person"])
        assert small["matches"] == matches[:1] and small["chosen"] == matches[2]
        assert small["chosen_rank"] == 1
        assert client.post(RECOMMEND_URL, json={"category": category, "limit": 501}).status_code == 422

    @pytest.mark.parametrize("category", ["public schools and education", None])
    def test_comparison_ballots_reproduce_direct_and_delivered_totals(
        self, client: TestClient, category: str | None
    ) -> None:
        # Compare a resident with a different district's representative, whose
        # office votes can differ from their ordinary personal record.
        first = post(client, RECOMMEND_URL, category=category, limit=1)
        other_office = next(p for p in service._simulation().office_votes if p != first["elected"])
        body = post(
            client, RECOMMEND_URL, category=category, limit=1, person=first["matches"][0]["person"],
            compare_with=other_office, include_ballots=True,
        )
        ballots = body["ballots"]
        assert len(ballots) == len({r["question_id"] for r in ballots}) == body["record"]["your_votes"]
        assert all(r["title"] and r["summary"] and r["viewer"] in {"yes", "no"} for r in ballots)
        assert body["chosen"] == first["matches"][0]
        assert body["comparison"]["person"] == other_office
        for key in ("chosen", "comparison", "representative"):
            match = body[key]
            assert match["votes"] == len(ballots)
            assert match["cast"] == sum(r[key] is not None for r in ballots)
            assert match["agreed"] == sum(r[key] == r["viewer"] for r in ballots)
            assert match["delivered"] == sum(
                (r[key] or r["representative"]) == r["viewer"] for r in ballots
            )

    def test_an_outside_delegate_does_not_erase_the_other_side_of_a_comparison(
        self, client: TestClient
    ) -> None:
        elected = post(client, RECOMMEND_URL, category=TAXES)["elected"]
        body = post(
            client, RECOMMEND_URL, category=TAXES, person=elected,
            compare_with="out-16", include_ballots=True,
        )
        assert body["comparison"] is None
        assert body["chosen"] == body["representative"]
        assert body["chosen"]["rank"] is None and body["chosen"]["tied"] == 1
        assert body["ballots"]
        assert all(
            r["comparison"] is None and r["chosen"] == r["representative"]
            for r in body["ballots"]
        )

    def test_nobody_without_a_record(self, client: TestClient) -> None:
        body = post(
            client, RECOMMEND_URL, category=TRANSPORT, preset="never-voted",
            person=KEEPER, compare_with=OTHER_KEEPER, include_ballots=True,
        )
        assert body["record"]["your_votes"] == 0 and body["matches"] == []
        assert body["recommended"] is None and body["representative"] is None
        assert body["chosen"] is None and body["comparison"] is None and body["ballots"] == []

    def test_a_new_wording_has_no_record(self, client: TestClient) -> None:
        body = post(client, RECOMMEND_URL, category=WRITTEN)
        assert body["record"] is None and body["matches"] == []
        assert body["recommended"] is None and body["representative"] is None


class TestScorecard:
    def card(self, client: TestClient, delegations: list[dict[str, str]], **extra: Any) -> dict[str, Any]:
        return post(client, SCORECARD_URL, delegations=delegations, **extra)

    def rows(self, body: dict[str, Any]) -> dict[str, dict[str, Any]]:
        return {row["arrangement"]: row for row in body["rows"]}

    def test_each_row_adds_up(self, client: TestClient) -> None:
        start = client.get(SCENARIO_URL).json()["viewer_delegations"]
        body = self.card(client, start)
        assert (body["questions"], body["direct"], body["skipped"]) == (40, 22, 18)
        rows = self.rows(body)
        assert set(rows) == {"own", "representative", "proxy"}
        assert rows["representative"]["matched"] == 8
        assert rows["representative"]["not_cast"] == 1
        assert rows["own"]["matched"] == 9 and rows["own"]["via_representative"] == 6
        assert rows["proxy"]["matched"] == 11
        assert rows["proxy"]["reached"] > body["skipped"]
        for row in body["rows"]:
            assert row["matched"] + row["contrary"] + row["not_cast"] == body["skipped"]
            assert row["fidelity"] == pytest.approx(row["matched"] / body["skipped"], abs=1e-4)
            assert row["not_cast"] <= row["via_representative"] <= body["skipped"]
            assert 0 <= row["reached"] <= body["questions"]
            assert row["overhead"] == pytest.approx(row["reached"] / body["questions"], abs=1e-4)

    def test_compare_the_same_skips_question_by_question(self, client: TestClient) -> None:
        scenario = client.get(SCENARIO_URL).json()
        card = self.card(client, scenario["viewer_delegations"])
        replay = card["replay"]
        history = client.get(f"{PEOPLE_URL}/{VIEWER}").json()["history"]
        skipped = {entry["question_id"] for entry in history if entry["how"] != "voted"}
        assert {entry["question_id"] for entry in replay} == skipped
        assert len(replay) == card["skipped"]
        rep = card["election"]["elected"]
        assert card["representative_record"] == post(client, RECOMMEND_URL, category=None)["representative"]
        assert any(item["outcomes"]["own"]["category"] for item in replay)
        assert any(
            len(item["outcomes"][name]["chain"]) > 2
            for item in replay for name in ("own", "proxy")
        )
        for name, row in self.rows(card).items():
            matches = misses = absent = fallback = 0
            for item in replay:
                ballot = item["outcomes"][name]
                assert ballot["chain"][0] == VIEWER
                if name == "representative":
                    assert ballot["chain"] == [VIEWER]
                if ballot["via_representative"]:
                    assert ballot["person"] == rep
                    assert ballot["choice"] == item["outcomes"]["representative"]["choice"]
                    fallback += 1
                else:
                    assert ballot["chain"][-1] == ballot["person"]
                if ballot["choice"] is None:
                    assert ballot["via_representative"] and ballot["agrees"] is None
                    absent += 1
                    continue
                choice, preferred = ballot["choice"], item["own_choice"]
                assert choice in (["yes"], ["no"]) and preferred in (["yes"], ["no"])
                agrees = choice == preferred
                assert ballot["agrees"] is agrees
                matches += int(agrees)
                misses += int(not agrees)
            assert (matches, misses, absent, fallback) == (
                row["matched"], row["contrary"], row["not_cast"], row["via_representative"]
            )

    def test_the_representative_covers_every_skipped_question(self, client: TestClient) -> None:
        body = self.card(client, [])
        rep = self.rows(body)["representative"]
        assert rep["via_representative"] == body["skipped"]
        assert rep["reached"] == 0
        election = body["election"]
        assert election["district"] == "district-1"
        assert election["elected"] in {c["person"] for c in election["candidates"]}
        assert sum(c["votes"] for c in election["candidates"]) == election["turnout"]
        assert election["turnout"] <= election["eligible"]
        assert election["office_rate"] == pytest.approx(0.96)

    def test_no_skipped_questions_has_no_stand_in_fidelity(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(service, "_voted_in_history", lambda resolved: True)
        body = self.card(client, [])
        assert body["skipped"] == 0 and body["direct"] == body["questions"]
        assert body["replay"] == []
        assert all(row["fidelity"] is None for row in body["rows"])

    def test_no_topics_uses_the_same_fallback_as_the_representative_row(
        self, client: TestClient
    ) -> None:
        rows = self.rows(self.card(client, []))
        for key in ("via_representative", "matched", "contrary", "not_cast", "fidelity"):
            assert rows["own"][key] == rows["representative"][key]

    def test_the_proxy_agrees_most_across_the_whole_history(
        self, client: TestClient
    ) -> None:
        proxy = self.card(client, [])["proxy"]
        best = post(client, RECOMMEND_URL, category=None)
        assert (proxy["person"] if proxy else None) == best["recommended"]
        if proxy:
            assert proxy == best["matches"][0] and proxy["clears"]
            topic = post(client, RECOMMEND_URL, category=TRANSPORT)
            assert proxy["votes"] > topic["record"]["your_votes"]

    def test_without_a_record_there_is_no_proxy(self, client: TestClient) -> None:
        body = self.card(client, [], preset="never-voted")
        rows = self.rows(body)
        assert body["proxy"] is None and body["representative_record"] is None
        for key in ("via_representative", "matched", "contrary", "not_cast", "fidelity"):
            assert rows["proxy"][key] == rows["representative"][key]

    def test_only_the_own_row_follows_the_delegations(self, client: TestClient) -> None:
        start = client.get(SCENARIO_URL).json()["viewer_delegations"]
        before, after = self.rows(self.card(client, start)), self.rows(self.card(client, []))
        assert before["own"] != after["own"]
        assert before["representative"] == after["representative"]
        assert before["proxy"] == after["proxy"]


class TestPersonalProxy:
    """One proxy across questions is an alternative to the viewer's topic list."""

    def test_proxy_is_opt_in_and_bypasses_the_router(self, client: TestClient) -> None:
        topics = delegations((TAXES, OTHER_KEEPER))
        usual = resolve(client, viewer_delegations=topics)
        assert question(usual, "q01")["receipt"]["proxy"] is None
        assert question(usual, "q01")["receipt"]["resolver"] == OTHER_KEEPER

        # Even a missing judgment in the saved topic list cannot block a proxy.
        active = resolve(
            client, viewer_delegations=[*topics, *delegations((WRITTEN, OTHER_KEEPER))],
            viewer_proxy=KEEPER, threshold=1.0,
        )
        assert active["unjudged_categories"] == []
        for item in active["questions"]:
            receipt = item["receipt"]
            assert receipt["outcome"] == "delegated" and receipt["proxy"] == KEEPER
            assert receipt["chain"] == [VIEWER, KEEPER]
            assert receipt["category"] is None and receipt["scores"] == []
        assert resolve(client, viewer_delegations=topics, viewer_proxy=None) == usual
        assert resolve(client, CLOSED_GENERAL, viewer_proxy=KEEPER) == resolve(
            client, CLOSED_GENERAL
        )

    def test_the_proxy_follows_their_proxy_only_until_the_first_vote(
        self, client: TestClient
    ) -> None:
        first = "d1-009"
        second = client.get(SCENARIO_URL).json()["proxies"][first]
        result = resolve(client, viewer_proxy=first)
        # The same proxy skipped the tax freeze but voted on the habitat grant.
        tax, grant = question(result, "q01"), question(result, "q10")
        assert tax["receipt"]["chain"] == [VIEWER, first, second]
        assert grant["receipt"]["chain"] == [VIEWER, first]
        for item in (tax, grant):
            assert item["receipt"]["proxy"] == first
            assert item["receipt"]["kept_because"] == "direct_vote"
            assert item["receipt"]["choice"] is not None

        trace = post(client, TRACE_URL, question_id="q01", viewer_proxy=first)
        assert trace["routing"]["metrics"] == tax["metrics"]
        assert all(step["topics"] == [] for step in trace["routing"]["steps"])
        for row in trace["sweep"]:
            assert row["routing"] == {**trace["routing"], "threshold": row["threshold"]}
        viewer = trace["routing"]["viewer"]
        assert viewer["chain"] == tax["receipt"]["chain"]
        assert viewer["resolver"] == second and viewer["kept_because"] == "direct_vote"
        assert viewer["representative"] is None and viewer["office_voted"] is None
        assert viewer["proxy"] == first
        assert all(
            row["reached_share"] == tax["metrics"]["delegated_share"]
            for row in trace["sweep"]
        )

    def test_direct_vote_breaks_a_proxy_loop_and_counts_for_others(
        self, client: TestClient
    ) -> None:
        other = "d2-050"
        scenario = client.get(SCENARIO_URL).json()
        assert scenario["proxies"][other] == VIEWER
        assert VIEWER not in scenario["proxies_without_record"].values()
        # The proxy arrangement is a fresh comparison across the whole
        # record. The resident never handed the viewer any topic.
        assert not any(
            d["delegator"] == other and d["delegate"] == VIEWER
            for d in scenario["delegations"]
        )
        loop = question(resolve(client, viewer_proxy=other), "q01")["receipt"]
        assert set(loop["loop"]) == {other, VIEWER}
        assert loop["representative"] == "d1-061" and loop["choice"] == ["yes"]
        route = post(client, TRACE_URL, question_id="q01", viewer_proxy=other)["routing"]["viewer"]
        assert route["loop"] == loop["loop"]
        assert route["representative"] is not None and isinstance(route["office_voted"], bool)

        cast = resolve(client, viewer_proxy=other, viewer_votes={"q01": ["yes"]})
        item = question(cast, "q01")
        receipt = item["receipt"]
        assert receipt["outcome"] == "direct_vote" and receipt["proxy"] is None
        assert receipt["chain"] == [VIEWER] and receipt["choice"] == ["yes"]
        assert other in {held["voter"] for held in item["inbox"]["held"]}
        assert question(cast, "q10")["receipt"]["proxy"] == other
        trace = post(client, TRACE_URL, question_id="q01", viewer_proxy=other, viewer_vote=["yes"])
        assert trace["routing"]["viewer"]["outcome"] == "direct_vote"
        assert trace["routing"]["viewer"]["loop"] is None
        assert trace["routing"]["viewer"]["representative"] is None
        assert trace["routing"]["metrics"] == item["metrics"]

    def test_proxy_preview_matches_switching_and_skips_direct_votes(
        self, client: TestClient
    ) -> None:
        topics = delegations((TAXES, KEEPER))
        preview = post(
            client, BACKTEST_URL, before=topics, after=topics,
            before_proxy=KEEPER, after_proxy=OTHER_KEEPER, viewer_direct=["q10"],
        )
        changes = {row["question_id"]: row for row in preview["open_changes"]}
        assert "q10" not in changes
        for side, proxy in (("before", KEEPER), ("after", OTHER_KEEPER)):
            result = resolve(client, viewer_proxy=proxy, viewer_delegations=topics)
            receipt = question(result, "q01")["receipt"]
            route = changes["q01"][side]
            assert route["proxy"] == proxy
            for key in ("outcome", "category", "set_aside", "chain", "resolver", "kept_because"):
                assert route[key] == receipt[key]
            summary = preview[side]
            assert (
                summary["delegated"] + summary["representative"] + summary["not_voted"]
                == preview["questions"]
            )
            assert route["representative"] == receipt["representative"]
            assert route["choice"] == receipt["choice"]
            assert all(row[side]["proxy"] == proxy for row in preview["changed"])
        assert len(preview["changed"]) == preview["questions"]

    def test_full_record_recommendations_and_a_different_proxy_on_the_scorecard(
        self, client: TestClient
    ) -> None:
        ranked = post(client, RECOMMEND_URL, category=None, person=KEEPER)
        suggested = post(client, SCORECARD_URL, delegations=[])
        assert ranked["chosen"]["person"] == KEEPER
        assert ranked["chosen_rank"] is not None
        chosen = post(client, SCORECARD_URL, delegations=[], viewer_proxy=KEEPER)
        assert chosen["proxy"] == ranked["chosen"]
        assert [r for r in chosen["rows"] if r["arrangement"] != "proxy"] == [
            r for r in suggested["rows"] if r["arrangement"] != "proxy"
        ]

    def test_a_manual_choice_needs_no_history(self, client: TestClient) -> None:
        preset = "never-voted"
        assert post(client, RECOMMEND_URL, category=None, preset=preset)["matches"] == []
        card = post(client, SCORECARD_URL, delegations=[], viewer_proxy=KEEPER, preset=preset)
        row = next(r for r in card["rows"] if r["arrangement"] == "proxy")
        # An explicit choice can still cast a ballot even without a ranking.
        assert row["via_representative"] < card["skipped"]
        assert row["matched"] + row["contrary"] + row["not_cast"] == card["skipped"]

    @pytest.mark.parametrize("person", [VIEWER, "nobody"])
    @pytest.mark.parametrize(
        "url,field,body",
        [
            (RESOLVE_URL, "viewer_proxy", {"ballot_paper": GENERAL}),
            (TRACE_URL, "viewer_proxy", {"question_id": "q01"}),
            (SCORECARD_URL, "viewer_proxy", {"delegations": []}),
            (BACKTEST_URL, "before_proxy", {"before": [], "after": []}),
            (BACKTEST_URL, "after_proxy", {"before": [], "after": []}),
        ],
    )
    def test_rejects_invalid_proxies(
        self, client: TestClient, url: str, field: str, body: dict[str, Any], person: str
    ) -> None:
        response = client.post(url, json={**body, field: person})
        assert response.status_code == 422
        assert "detail" in response.json()
