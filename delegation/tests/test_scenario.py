"""Tests for the curated scenario file and the population it runs on."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

from delegation import (
    add_delegation,
    create_category,
    eligible_voters,
    resolve_ballot_paper,
)
from delegation.history import date_papers, load_history
from delegation.scenario import (
    SCENARIO_PATH,
    SCENARIO_SIMULATION,
    InvalidScenarioError,
    load_scenario,
)
from delegation.simulate import CITY, VIEWER, district_id, simulate_network

ROOT = Path(__file__).resolve().parents[2]
SCENARIO = load_scenario()
SIMULATION = simulate_network(
    SCENARIO.pool,
    SCENARIO_SIMULATION,
    SCENARIO.nesting,
    SCENARIO.wordings,
    SCENARIO.history,
    viewer_position=SCENARIO.viewer.position,
)

# The twelve broad topics the history was written to cover
BROAD = (
    "all things taxes",
    "the city budget and spending",
    "the environment and conservation",
    "water and sewer systems",
    "public schools and education",
    "housing and land use",
    "transportation and roads",
    "policing and public safety",
    "public health and health care",
    "wages and working conditions",
    "how elections are run",
    "parks and recreation",
)


class TestScenarioFile:
    def test_pool_papers_and_judgments(self) -> None:
        assert len(SCENARIO.categories) == 50
        assert len(SCENARIO.papers) == 12
        assert [
            (entry.id, entry.paper.jurisdiction) for entry in SCENARIO.open_papers
        ] == [
            ("district-2-special-2", district_id(2)),
            ("city-general-3", CITY),
            ("district-1-special-3", district_id(1)),
            ("city-advisory-2", CITY),
        ]
        assert len(SCENARIO.closed_papers) == 8
        assert all(entry.closes_in_days < 0 for entry in SCENARIO.closed_papers)
        # Every labelled question is used once.
        assert len(SCENARIO.questions) == 68
        assert len(SCENARIO.judgments) == 68 * 50
        assert SCENARIO.model == "jev-1.14.0"

    def test_nesting_includes_tree_frogs_and_the_evaluations_pairs(self) -> None:
        frogs = create_category("the well-being of tree frogs in the Amazon").id
        environment = create_category("the environment and conservation").id
        assert (frogs, environment) in SCENARIO.nesting
        pool = {category.id for category in SCENARIO.pool}
        within = [pair for pair in SCENARIO.nesting if pool.issuperset(pair)]
        assert len(within) == 11
        assert len(SCENARIO.nesting) == 43

    def test_lookups(self) -> None:
        assert SCENARIO.paper("city-general-3").title == "Port Alder general ballot"
        assert SCENARIO.measure("q03").label == "Measure B"
        with pytest.raises(KeyError):
            SCENARIO.measure("q99")
        assert SCENARIO.category(SCENARIO.categories[0].id) == SCENARIO.categories[0]
        assert SCENARIO.category("cat_missing") is None
        with pytest.raises(KeyError):
            SCENARIO.paper("no such paper")

    def test_the_file_carries_no_evaluation_labels(self) -> None:
        text = SCENARIO_PATH.read_text(encoding="utf-8")
        assert "acceptable" not in text and "squarely_inside" not in text

    def test_the_file_matches_a_rebuild_from_the_recorded_answers(self) -> None:
        rebuilt = subprocess.run(
            [
                sys.executable,
                "-c",
                "import sys; sys.path.insert(0, 'scripts');"
                "import build_delegation_scenario as b; sys.stdout.buffer.write(b.scenario_bytes())",
            ],
            cwd=ROOT,
            capture_output=True,
            check=True,
        ).stdout
        assert json.loads(rebuilt) == json.loads(
            SCENARIO_PATH.read_text(encoding="utf-8")
        )

    def broken(self, tmp_path: Path, **changes: object) -> Path:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))
        raw.update(changes)
        path = tmp_path / "scenario.json"
        path.write_text(json.dumps(raw), encoding="utf-8")
        return path

    def test_wrong_schema_is_rejected(self, tmp_path: Path) -> None:
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, schema="other"))

    def test_missing_judgment_is_rejected(self, tmp_path: Path) -> None:
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, judgments={}))

    def test_category_id_must_match_its_text(self, tmp_path: Path) -> None:
        categories = [{"id": "cat_wrong", "text": "all things taxes"}]
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, categories=categories))

    def test_nesting_outside_the_pool_is_rejected(self, tmp_path: Path) -> None:
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, nesting=[["cat_a", "cat_b"]]))

    def viewer(self, **changes: object) -> dict[str, object]:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))["viewer"]
        raw.update(changes)
        return dict(raw)

    def test_the_viewer_starts_with_eight_pool_delegations(self) -> None:
        viewer = SCENARIO.viewer
        pool = {category.text for category in SCENARIO.categories}
        assert len(viewer.delegations) == 8
        assert {text for text, _ in viewer.delegations} <= pool
        assert all(
            delegate in SIMULATION.network.persons for _, delegate in viewer.delegations
        )
        closed = {
            question.id
            for entry in SCENARIO.closed_papers
            for question in entry.paper.questions
        }
        assert viewer.missed and viewer.voted_directly
        assert viewer.missed | viewer.voted_directly <= closed

    def test_a_viewer_category_outside_the_pool_is_rejected(
        self, tmp_path: Path
    ) -> None:
        delegations = [{"category": "something nobody judged", "delegate": "d1-003"}]
        with pytest.raises(InvalidScenarioError):
            load_scenario(
                self.broken(tmp_path, viewer=self.viewer(delegations=delegations))
            )

    def test_a_missed_question_must_have_closed(self, tmp_path: Path) -> None:
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, viewer=self.viewer(missed=["q01"])))

    def test_a_paper_cannot_close_today(self, tmp_path: Path) -> None:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))
        raw["ballot_papers"][0]["closes_in_days"] = 0
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, ballot_papers=raw["ballot_papers"]))

    def test_a_paper_must_open_before_it_closes(self, tmp_path: Path) -> None:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))
        raw["ballot_papers"][0]["opens_in_days"] = raw["ballot_papers"][0]["closes_in_days"]
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, ballot_papers=raw["ballot_papers"]))

    def test_an_open_paper_has_already_opened(self) -> None:
        for entry in SCENARIO.open_papers:
            assert entry.opens_in_days <= 0 < entry.closes_in_days


class TestMeasures:
    def test_every_measure_has_what_a_ballot_paper_prints(self) -> None:
        for entry in SCENARIO.papers:
            labels = [measure.label for measure in entry.measures]
            assert labels == sorted(labels) and len(set(labels)) == len(labels)
            for measure in entry.measures:
                assert measure.wording.endswith((".", "?"))
                assert measure.kind and measure.fiscal and measure.placed_by
                if measure.ballot_type == "single_choice":
                    assert [o.id for o in measure.question.options] == ["yes", "no"]
                    assert measure.argument_for and measure.argument_against
                else:
                    assert len(measure.question.options) >= 3
                    assert set(measure.option_notes) == {
                        o.id for o in measure.question.options
                    }

    def test_some_measures_are_ranked_and_some_take_approvals(self) -> None:
        types = {
            measure.question.id: measure.ballot_type
            for entry in SCENARIO.papers
            for measure in entry.measures
            if measure.ballot_type != "single_choice"
        }
        assert types == {
            "q41": "ranked",
            "q66": "ranked",
            "q60": "approval",
            "q67": "approval",
        }
        # One of each has closed and one of each is open.
        closed = {q.id for entry in SCENARIO.closed_papers for q in entry.paper.questions}
        assert {"q41", "q67"} <= closed and not {"q66", "q60"} & closed

    def test_a_sited_measure_knows_its_place(self) -> None:
        assert SCENARIO.measure("q34").site == (0.3, 0.3)
        assert SCENARIO.measure("q03").site is None
        # A choice among sites has no single place.
        assert SCENARIO.measure("q60").site is None

    def test_provisional_questions_are_the_reworded_ones(self) -> None:
        assert SCENARIO.provisional <= {q.id for q in SCENARIO.questions}

    def test_an_unknown_ballot_type_is_rejected(self, tmp_path: Path) -> None:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))
        raw["ballot_papers"][0]["measures"][0]["ballot_type"] = "score"
        path = tmp_path / "scenario.json"
        path.write_text(json.dumps(raw), encoding="utf-8")
        with pytest.raises(InvalidScenarioError):
            load_scenario(path)


class TestViewerPast:
    def test_changes_lead_to_the_starting_delegations(self) -> None:
        viewer = SCENARIO.viewer
        assert viewer.delegations_on(0) == viewer.delegations
        assert viewer.delegations_on(-400) == ()
        # The account opened with four categories.
        opened = dict(viewer.delegations_on(-340))
        assert set(opened) == {
            "public schools and education",
            "all things taxes",
            "the environment and conservation",
            "housing and land use",
        }
        today = dict(viewer.delegations)
        assert today["all things taxes"] != opened["all things taxes"]
        for paper in SCENARIO.closed_papers:
            then = dict(viewer.delegations_on(paper.closes_in_days))
            assert then["all things taxes"] == opened["all things taxes"]
        assert opened["housing and land use"] != today["housing and land use"]
        assert dict(viewer.delegations_on(-300))["housing and land use"] == today[
            "housing and land use"
        ]

    def test_every_past_delegate_is_a_person(self) -> None:
        for change in SCENARIO.viewer_changes(VIEWER):
            assert change.delegator == VIEWER and change.day < 0
            for person in (change.before, change.after):
                assert person is None or person in SIMULATION.network.persons

    def test_a_change_that_does_not_lead_to_today_is_rejected(
        self, tmp_path: Path
    ) -> None:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))
        raw["viewer"]["changes"].append(
            {"day": -5, "category": "all things taxes", "before": None, "after": "d1-001"}
        )
        path = tmp_path / "scenario.json"
        path.write_text(json.dumps(raw), encoding="utf-8")
        with pytest.raises(InvalidScenarioError):
            load_scenario(path)


class TestScenarioPopulation:
    def test_every_question_resolves_for_every_eligible_voter(self) -> None:
        for entry in SCENARIO.papers:
            voters = eligible_voters(SIMULATION.network, entry.paper.jurisdiction)
            resolutions = resolve_ballot_paper(
                SIMULATION.network, entry.paper, SCENARIO.judgments
            )
            for resolution in resolutions.values():
                assert resolution.voters == voters
                assert sum(resolution.weights().values()) == len(voters)

    def test_only_district_two_is_issued_the_special_ballot(self) -> None:
        special = SCENARIO.paper("district-2-special-2").paper
        voters = eligible_voters(SIMULATION.network, special.jurisdiction)
        assert len(voters) == SCENARIO_SIMULATION.residents_per_district
        assert VIEWER not in voters
        assert all(voter.startswith("d2-") for voter in voters)

    def test_the_viewer_answers_for_voters_in_a_district_they_do_not_live_in(
        self,
    ) -> None:
        special = SCENARIO.paper("district-2-special-2").paper
        resolutions = resolve_ballot_paper(
            SIMULATION.network, special, SCENARIO.judgments
        )
        held = {
            question: resolution.weights().get(VIEWER, 0)
            for question, resolution in resolutions.items()
        }
        assert max(held.values()) >= 1

    def test_delegation_matters_on_the_general_ballot(self) -> None:
        general = SCENARIO.paper("city-general-3").paper
        resolutions = resolve_ballot_paper(
            SIMULATION.network, general, SCENARIO.judgments
        )
        delegated = [
            sum(trace.delegated for trace in resolution.traces.values())
            for resolution in resolutions.values()
        ]
        assert sum(count > 20 for count in delegated) >= 10

    def test_nobody_delegates_a_question_about_no_category(self) -> None:
        advisory = SCENARIO.paper("city-advisory-2").paper
        resolutions = resolve_ballot_paper(
            SIMULATION.network, advisory, SCENARIO.judgments
        )
        flag = resolutions["q66"]  # New city flag
        assert sum(trace.delegated for trace in flag.traces.values()) == 0

    def test_the_viewers_narrow_categories_overrule_the_broad_ones(self) -> None:
        # The authored account holds both pairs regardless of whether a
        # simulated resident found better delegates on both topics.
        network = SIMULATION.network
        for text, delegate in SCENARIO.viewer.delegations:
            network = add_delegation(network, VIEWER, create_category(text), delegate)
        general = SCENARIO.paper("city-general-3").paper
        resolutions = resolve_ballot_paper(network, general, SCENARIO.judgments)
        for question, narrow, broad in (
            ("q03", "sales tax rates", "all things taxes"),
            ("q10", "the well-being of tree frogs in the Amazon", "the environment and conservation"),
        ):
            decision = resolutions[question].decisions[VIEWER]
            assert decision.category == create_category(narrow).id
            assert decision.set_aside == (create_category(broad).id,)


class TestWordings:
    """Other wordings of pool categories, and the groups derived from them."""

    def text(self, category_id: str) -> str:
        category = SCENARIO.category(category_id)
        assert category is not None
        return category.text

    def group(self, text: str) -> set[str]:
        return {self.text(member) for member in SCENARIO.group_of(create_category(text).id)}

    def test_the_pool_and_its_other_wordings(self) -> None:
        assert len(SCENARIO.pool) == 30
        assert SCENARIO.categories[:30] == SCENARIO.pool
        others = [w for wordings in SCENARIO.wordings.values() for w in wordings]
        assert len(others) == 20 and len(SCENARIO.wordings) == 11
        assert {category.id for category in SCENARIO.pool}.isdisjoint(
            wording.id for wording in others
        )
        assert set(SCENARIO.wordings) <= {category.id for category in SCENARIO.pool}

    def test_every_category_is_in_exactly_one_group(self) -> None:
        members = [member for group in SCENARIO.groups for member in group]
        assert sorted(members) == sorted(category.id for category in SCENARIO.categories)
        assert sum(len(group) > 1 for group in SCENARIO.groups) == 11

    def test_wordings_of_the_same_thing_are_grouped(self) -> None:
        assert self.group("all things taxes") == {
            "all things taxes",
            "taxes",
            "anything to do with taxes",
        }
        assert self.group("ranked-choice voting") == {
            "ranked choice voting",
            "ranked-choice voting",
        }

    def test_a_narrower_or_broader_wording_is_nested_not_grouped(self) -> None:
        # The decision model read these four as narrower or broader than the
        # pool category they were written beside, so they stand alone.
        for alone in (
            "tax policy",
            "the environment",
            "schools and education",
            "housing and zoning",
        ):
            assert self.group(alone) == {alone}
        taxes = create_category("all things taxes").id
        assert (create_category("tax policy").id, taxes) in SCENARIO.nesting
        schools = create_category("public schools and education").id
        assert (schools, create_category("schools and education").id) in SCENARIO.nesting

    def test_no_group_joins_two_pool_categories(self) -> None:
        pool = {category.id for category in SCENARIO.pool}
        assert all(len(pool.intersection(group)) <= 1 for group in SCENARIO.groups)

    def test_grouped_categories_are_never_nested(self) -> None:
        for narrow, broad in SCENARIO.nesting:
            assert broad not in SCENARIO.group_of(narrow)

    def test_a_category_outside_the_network_is_its_own_group(self) -> None:
        assert SCENARIO.group_of("cat_missing") == ("cat_missing",)

    def test_rewording_preserves_rankings_and_all_chosen_delegates(self) -> None:
        plain = simulate_network(
            SCENARIO.pool,
            SCENARIO_SIMULATION,
            SCENARIO.nesting,
            history=SCENARIO.history,
            viewer_position=SCENARIO.viewer.position,
        )
        base = {
            wording.id: pool_id
            for pool_id, wordings in SCENARIO.wordings.items()
            for wording in wordings
        }
        choice, original = SIMULATION.choice, plain.choice
        assert choice is not None and original is not None
        assert sum(d.category in base for d in choice.chosen) > 100
        assert tuple(
            (person, base.get(category, category)) for person, category in SIMULATION.considered
        ) == plain.considered
        for person, category in SIMULATION.considered:
            assert choice.ranked(person, category) == original.ranked(
                person, base.get(category, category)
            )
        assert sorted(
            (d.delegator, base.get(d.category, d.category), d.delegate)
            for d in SIMULATION.network.delegations
        ) == sorted(
            (d.delegator, d.category, d.delegate) for d in plain.network.delegations
        )

    def test_residents_can_choose_each_other_on_the_same_topic(self) -> None:
        choice = SIMULATION.choice
        assert choice is not None
        network = SIMULATION.network
        reciprocal = [
            d for d in choice.chosen
            if network.delegate_for(d.delegate, d.category) == d.delegator
        ]
        assert reciprocal
        for d in reciprocal:
            assert choice.ranked(d.delegator, d.category)[0] == d.delegate
            assert choice.ranked(d.delegate, d.category)[0] == d.delegator

    def test_nobody_writes_one_category_two_ways(self) -> None:
        base = {
            wording.id: pool_id
            for pool_id, wordings in SCENARIO.wordings.items()
            for wording in wordings
        }
        held = [
            (d.delegator, base.get(d.category, d.category))
            for d in SIMULATION.network.delegations
        ]
        assert len(held) == len(set(held))

    def test_every_wording_is_chosen_on_its_topics_record(self) -> None:
        choice = SIMULATION.choice
        assert choice is not None
        for pool_id, wordings in SCENARIO.wordings.items():
            for wording in wordings:
                assert choice.records[wording.id] == choice.records[pool_id]


class TestHistory:
    """The direct-voting years and the city chosen from them (slice H2)."""

    def test_every_broad_topic_has_twenty_past_questions(self) -> None:
        for text in BROAD:
            topic = create_category(text).id
            count = sum(topic in topics for topics in SCENARIO.history.topics.values())
            assert count >= 20, text

    def test_every_past_question_is_on_one_paper_before_the_switch(self) -> None:
        history = SCENARIO.history
        assert len(history.questions) == len(load_history())
        placed = [q for paper in history.papers for q in paper.questions]
        assert sorted(placed) == sorted(p.question.id for p in history.questions)
        issued = {p.question.id: p.jurisdiction for p in history.questions}
        for paper in history.papers:
            assert paper.closes < history.switch_day
            assert all(issued[q] == paper.jurisdiction for q in paper.questions)

    def test_the_switch_comes_before_every_delegation(self) -> None:
        switch = SCENARIO.history.switch_day
        assert switch < min(entry.closes_in_days for entry in SCENARIO.papers)
        assert switch <= min(day for day, *_ in SCENARIO.viewer.changes)
        assert switch <= SCENARIO_SIMULATION.earliest_change
        assert all(change.day >= switch for change in SIMULATION.changes)

    def test_the_papers_are_dated_by_the_seeded_rule(self) -> None:
        assert date_papers(load_history(), SCENARIO_SIMULATION.seed) == (
            SCENARIO.history.papers
        )

    def test_topics_are_pool_categories(self) -> None:
        pool = {category.id for category in SCENARIO.pool}
        assert all(topics <= pool for topics in SCENARIO.history.topics.values())

    def test_the_district_election_includes_the_viewers_authored_vote(self) -> None:
        home = district_id(1)
        for district, election in SIMULATION.elections.items():
            assert (VIEWER in election.chose) == (district == home)
            assert VIEWER not in election.candidates
        assert SIMULATION.representatives[VIEWER] == SIMULATION.elections[home].elected

    def test_every_resident_choice_ranks_first_on_its_own_pre_switch_questions(self) -> None:
        choice = SIMULATION.choice
        assert choice is not None
        topics = SCENARIO.history.topics
        for record in choice.records.values():
            assert record.own == tuple(
                q.question.id
                for q in SCENARIO.history.questions
                if record.topic in topics[q.question.id]
            )
        authored = {d for d in SIMULATION.network.delegations if d.delegate == VIEWER}
        assert len(authored) == len(SCENARIO_SIMULATION.viewer_inbound)
        assert set(SIMULATION.network.delegations) - authored == set(choice.chosen)
        assert all(d.delegator not in SIMULATION.office_votes for d in authored)
        for d in choice.chosen:
            assert choice.ranked(d.delegator, d.category)[0] == d.delegate
            assert d.delegate not in (d.delegator, SIMULATION.representatives[d.delegator])

    def test_only_authored_delegations_name_someone_outside_the_city(self) -> None:
        simulated = {d.delegate for d in SIMULATION.network.delegations}
        assert not any(person.startswith("out-") for person in simulated)
        named = {
            person
            for _, person in SCENARIO.viewer.delegations
            if person.startswith("out-")
        }
        named |= {
            person
            for _, _, before, after in SCENARIO.viewer.changes
            for person in (before, after)
            if person is not None and person.startswith("out-")
        }
        # The viewer used an outside delegate for taxes on the closed ballots.
        assert named == {"out-16"}

    def history(self, **changes: object) -> dict[str, object]:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))["history"]
        raw.update(changes)
        return dict(raw)

    def broken(self, tmp_path: Path, history: dict[str, object]) -> Path:
        raw = json.loads(SCENARIO_PATH.read_text(encoding="utf-8"))
        raw["history"] = history
        path = tmp_path / "scenario.json"
        path.write_text(json.dumps(raw), encoding="utf-8")
        return path

    def test_a_past_paper_after_the_switch_is_rejected(self, tmp_path: Path) -> None:
        history = self.history()
        papers = list(history["papers"])  # type: ignore[call-overload]
        papers[0] = {**papers[0], "closes_in_days": -300}
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, self.history(papers=papers)))

    def test_a_switch_after_the_first_paper_is_rejected(self, tmp_path: Path) -> None:
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, self.history(switch_day=-100)))

    def test_a_topic_outside_the_pool_is_rejected(self, tmp_path: Path) -> None:
        history = self.history()
        questions = list(history["questions"])  # type: ignore[call-overload]
        questions[0] = {**questions[0], "topics": ["cat_missing"]}
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, self.history(questions=questions)))

    def test_a_question_on_two_papers_is_rejected(self, tmp_path: Path) -> None:
        history = self.history()
        papers = list(history["papers"])  # type: ignore[call-overload]
        papers[1] = {**papers[1], "questions": [*papers[1]["questions"], papers[0]["questions"][0]]}
        with pytest.raises(InvalidScenarioError):
            load_scenario(self.broken(tmp_path, self.history(papers=papers)))
