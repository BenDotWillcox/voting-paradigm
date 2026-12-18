# AGENTS.md

Guidance for Codex working in this repository. This is a living document — edit it when architecture changes, not the other way around.

## What this project is

**Future Democratic Systems Lab is a portfolio of demos exploring potential improvements to democratic voting.** Each demo isolates a specific friction that has blocked better voting practice from being adopted at scale, and shows how modern technology — AI agents, statistical preference modeling, optimization, network analysis — could plausibly dissolve it. The demos share infrastructure (one repo, one Next.js shell, one FastAPI service, one DB) but are conceptually independent: each is a self-contained answer to one objection against electoral reform.

The umbrella thesis: the gap between *what voting theory recommends* and *what real polities use* is technological as much as political. Better methods, better districts, better delegation, better preference articulation — none have spread because the practical machinery wasn't there. This project builds parts of that machinery as proofs of concept.

**This is a portfolio project**, not a product. The audience is AI/ML
engineers evaluating the author's work. Synthetic personas drive development
benchmarks; final preference evidence may include one explicitly labeled
personal case study and a separately approved small opt-in pilot. There are no
real elections, binding outcomes, production accounts, auth-hardening, crypto,
identity verification, or scale requirements. Optimization target:
*demonstrated judgment, clean architecture, and depth in AI engineering,
statistical modeling, and systems design.*

### The demos

Each demo is a top-level route in the web app and a domain package on the Python side. Demos can compose where it falls out naturally (e.g. an electorate produced by the districting demo can feed the methods comparison) but each must stand alone as a portfolio artifact.

| # | Demo | Route | Status | Core showcase |
|---|------|-------|--------|---------------|
| 1 | **Voting methods comparison** — same ballots, multiple resolution methods, side-by-side winners | `/methods` | Instrument, paradox gallery, atlas and simulation built | Voting theory rigor, electoral criteria, reproducibility |
| 2 | **Agent voting via preference models** — LLM-elicited preference posterior; agent casts a ballot under uncertainty | `/preferences` | In progress | Bayesian inference, embeddings, active learning, LLM orchestration |
| 3 | **Algorithmic districting** — fair, transparent district maps under explicit constraints | `/districts` | One page: the nine-chapter Michigan algorithm walkthrough, then the four-anchor block-plan explorer | Optimization, graph algorithms, geo data, fairness metrics |
| 4 | **Apportionment** — how many seats each state gets, and how House size drives interstate district inequality | `/apportionment` (story), `/apportionment/explore` | Live; methods comparison deferred | Apportionment math, data storytelling, reproducibility |
| 5 | **Liquid democracy** — voters hand self-written categories of decisions to people they trust | `/liquid` (essay), `/liquid/study` (original study), `/liquid/votes` (account), `/liquid/hub`, `/liquid/representation`, `/liquid/people/[username]` | The essay links to a simulated account with My Ballot, list and network views of delegations, profiles, a representation comparison and guided experiments. | Decision-model routing, graph algorithms, simulation |
| 6 | **Expressive ballots** — question-specific interfaces for directly declared utility | `/expressive` | In progress; tax ballot and same-electorate results walkthrough | Preference elicitation, constrained interaction, explicit aggregation assumptions |

The list is open — additional demos can be added as peer packages without disturbing existing ones. New demos must justify themselves by isolating a *distinct* friction with a *distinct* technical showcase; otherwise they're noise.

### Explicitly out of scope

- Real elections, binding outcomes, cryptographic voting
- Real user accounts, identity verification, multi-tenancy
- Mobile apps, on-chain anything, production-grade ops
- A "grand unified" demo that ties everything together — let each speak for itself; cross-demo composition is opportunistic, not architectural

## Working with the user

- **Domain expertise:** the user knows voting theory deeply. Ask clarifying questions about electoral behavior rather than assuming. Cite criteria (Condorcet, monotonicity, IIA, etc.) when discussing trade-offs.
- **Reviews code before committing:** walk through logic when requested; don't bundle unrelated changes.
- **Python > TypeScript for numerical/ML work:** scipy, numpy, PyTorch ecosystem. TypeScript is for the web frontend only.
- **Git workflow:** feature branches + PRs. Never commit without asking.
- **Project review skills:** use the focused checklists under `.claude/skills/`
  for database, Server Action, voting-package, voting-method, and PR-review
  work.

## Architecture

Two processes. One web app, one Python service.

```
┌─────────────────────┐        ┌──────────────────────────────┐
│ Next.js 15 (App     │◄──────►│ FastAPI (Python 3.11)        │
│ Router) + React 18  │  HTTP  │ One service, one router/demo │
│ Routes: /methods,   │        │  /api/voting/...             │
│ /preferences,       │        │  /api/preferences/...        │
│ /districts (future),│        │  /api/districting/... (future)│
│ /liquid            │        │  /api/delegation/...          │
│ Server Actions →    │        │  /api/personas/...    (future)│
│ Python API client   │        │  /api/agents/...      (future)│
└──────────┬──────────┘        └────────────┬─────────────────┘
           │                                │
           ▼                                ▼
    ┌──────────────────────────────────────────┐
    │ PostgreSQL (Drizzle ORM, single schema)  │
    │  - Next.js owns writes via Server Actions│
    │  - Python reads only (never writes DB)   │
    └──────────────────────────────────────────┘
```

**Why two processes, not one:**
- Next.js owns UI, routing, forms, auth boundary, and DB writes
- Python owns numerical modeling (scipy/numpy), voting resolution logic, LLM orchestration, and simulation
- The boundary forces clean contracts (Pydantic request/response models, typed TS clients) which doubles as portfolio signal

**Why one Python process, not two:** the previous split (`voting/api` on :8000, `preferences/api` on :8001) had no justification beyond accidental evolution. One FastAPI app with multiple routers is simpler to run, document, and demonstrate.

**Why Python never writes the DB:** single source of authority. Server Actions handle persistence; Python receives state and returns updated state, stateless per-call. This keeps the transactional story simple and makes Python endpoints trivially reproducible given an input state.

## Repository layout

```
.claude/skills/              Versioned project review checklists
app/                        Next.js App Router pages (incl. /methods demo explorer)
components/                 React components (domain subfolders + ui/ for shadcn)
actions/                    Server Actions — "use server", return ActionResult<T>
db/
  schema/                   Drizzle table definitions (one file per domain)
  queries/                  Pure DB functions — no revalidation, throw on error
  migrations/               Drizzle-generated SQL + journal (never hand-edit)
lib/
  *-api.ts                  Typed clients for the Python service (server-only)
  validations/              Zod schemas (form + JSONB boundary validation)
types/                      Shared TS types
voting/                     Python: pure voting methods + ballot types       [demo 1]
preferences/                Python: preference modeling                       [demo 2]
personas/                   Python: simulated voter generation               (future) [demo 2]
agents/                     Python: agent voting policies                    (future) [demo 2]
districting/                Python: redistricting algorithms                 (future) [demo 3]
apportionment/              Python: House apportionment + essay analyses              [demo 4]
delegation/                 Python: liquid democracy delegation graphs       (future) [demo 5]
expressive/                 Python: scalar ballots + synthetic electorate             [demo 6]
eval/                       Python: synthetic + human-measure evaluation       [cross-demo]
api/                        Python: FastAPI app, one router per demo
prompts/                    Project scope + documentation
```

**Domain packages are import-isolated.** `voting/` does not import `preferences/`; `districting/` does not import `delegation/`. `api/` imports every domain but domains do not import `api/`. No circular deps; every package is testable without the HTTP layer.

**`voting/` is a foundational primitive, not a demo-specific package.** Other demo packages MAY import `voting/` (liquid democracy resolves delegated tallies; districting may simulate within-district elections; agent voting casts ballots that are tallied by voting methods). This is the only such cross-demo dependency that's allowed by default — everything else is independent.

**All other demo packages are mutually isolated.** `preferences/` does not import `districting/`; `delegation/` does not import `preferences/`. If a demo's *UI* wants to compose another demo's results, it does so at the API or Server Action layer, not by reaching into another demo's Python package. Shared types that genuinely belong to multiple demos (e.g. an `Electorate` definition) get lifted into a small, clearly-named shared package rather than living inside one demo's namespace.

## Data model

The schema grows per-demo. Each demo owns its own tables, namespaced by clear prefixes (`measure_*`, `preference_*`, future `district_*`, `delegation_*`). Cross-demo joins are allowed but go through small, deliberate shared tables (`user`, `electorate`) that genuinely belong to more than one demo.

### Shared (used by ≥2 demos)

- **`user`** — actors (simulated personas authored by one real user). Used everywhere voters appear.
- **`domain`, `program`** — two-level topic taxonomy. Used for measure filtering (demo 1). Demo 5 does not reuse it: delegation categories are voter-written text.
- **`electorate`** — a named simulated population with generation parameters and a seed. Reproducible. Used by demos 1, 2, 3, and 5 — different demos populate it from different sources (synthetic preference distributions, geo-grounded sampling, etc).

### Demos 1 + 2 (methods comparison + agent voting)

These two demos share the ballot-measure backbone because demo 2 is structurally "demo 1 + a preference-driven agent."

- **`ballot_measure`** — a question posed to voters. Imported (source = ballotpedia) or user-created (source = user). Structurally identical; only source/author differs. Has title, summary, ballot type, jurisdiction, options.
- **`measure_option`** — ordered choices for a measure (yes/no is 2 rows; candidate race is N rows).
- **`measure_topic`** — junction table linking measures to domains/programs for filtering.
- **`resolution_run`** — `(measure_id, electorate_id, method, seed, result_jsonb, computed_at)`. One measure can have many runs — same measure, same electorate, different methods = the side-by-side comparison that defines demo 1.
- **`preference_session`** — a user's preference elicitation session (state snapshot as JSONB). Demo 2.
- **`preference_response`** — audit trail, one row per answered question. Demo 2.

### Demo 3 (districting) — schema TBD

Anticipated: tables for jurisdictions, units (e.g. census blocks), proposed district maps, and run records of districting algorithms with their parameters and fairness metrics. Geo data lives in PostGIS columns or referenced shapefiles — to be decided when demo 3 is scoped.

### Demo 5 (liquid democracy) — no tables in the first version

The first version keeps the viewer's delegations and votes in the browser's local storage and adds no tables. If networks are saved later, the anticipated tables are delegations as `(delegator, category text, delegate)`, recorded decision-model judgments, and run records keyed by (ballot hash, network hash, judgment snapshot hash, threshold, method, seed). There are no edge weights and no per-topic vote weights: each voter's ballot is a copy of their resolver's ballot.

### Schema vocabulary

- **Measure ≠ election.** A measure is the *question*. Resolving it under a specific method with a specific electorate is a `resolution_run`. "Election" is overloaded and not used in schema names.
- **Ballot type** (the shape of a voter's input: single_choice / approval / ranked / score / quadratic) is stored on the measure; it constrains what ballots voters can cast.
- **Resolution method** (how ballots tally: plurality / IRV / Borda / Ranked Pairs / Score / Approval / Quadratic) is chosen per run, not per measure — a single ranked-choice measure can be resolved by IRV *and* Borda *and* Ranked Pairs for comparison.

## Per-demo technical surface

Each demo has its own AI/ML/systems story. The depth lives here. Demo 1 (voting
methods) is mostly about correctness and rigor; its conventions are enforced in
the voting package tests and module documentation. Demos 2, 3, 5 and 6 are detailed
below.

## Demo 2: Agent voting via preference models

### Preference-model tracks

**Implemented structured baselines — fixed bank of 36 civic-value items:**

- **Gaussian linear utility model.** Gaussian likelihood on continuous strength
  observations; closed-form Kalman-style posterior update. Fast,
  interpretable, and uncertainty-native.
- **Bradley-Terry + Laplace approximation.** Logistic likelihood on signed
  strength, with `|strength|/10` as per-observation weight. The posterior is
  approximated as Gaussian around the MAP.

**Primary human-measure showcase — previously unanswered civic decisions:**

- The participant and model receive the same versioned neutral packet.
- Political identity, partisan voting history, and demographic proxies are not
  model inputs.
- Every model freezes full option probabilities before the participant's
  answer enters evidence.
- Measures share one standardized fictional jurisdiction but remain legally and
  fiscally independent; preference evidence accumulates.
- The model ladder compares fixed/adaptive structured baselines, a direct LLM,
  and an LLM-plus-explicit-posterior hybrid. An embedding/Bayesian-last-layer
  model remains a candidate hybrid representation, not an assumed winner.
- Primary outcomes are prequential log loss and high-confidence delegated
  error. Question efficiency, follow-up quality, and cross-format ballot
  fidelity are secondary.

See `eval/README.md` for the source-level contract,
`eval/fixtures/preference_eval_dev_v1.json` for the non-held-out fixture, and
`python -m eval.run_human_measure_eval` for the deterministic Phase 2 replay.

**Phase 4A architecture (frozen):** the LLM is a provider-neutral elicitation
orchestrator, not the durable preference store. It may select vetted questions,
clarify existing evidence, and inspect typed posterior metrics; only the
explicit preference model may update posterior state from eligible typed
evidence. The ballot semantic mapper and prediction readout are separate from
preference storage. A direct LLM predictor is mandatory as an experimental
control, while the intended candidate architecture is an LLM plus explicit
posterior. Inferred conversational evidence has zero weight until participant
confirmation.

Primary held-out elicitation cannot inspect a target ballot or ask a
target-specific question after exposure. All predictors receive the same
neutral packet and evidence cutoff. The action rule is held constant: select
the top-probability option for single choice, emit a valid format-specific
prediction for rich ballots, display confidence, and permit participant
override or abstention. Model abstention/deferral is not allowed; confidence
thresholds are diagnostics and a future user-controlled authorization policy.
The machine-readable contract is
`eval/fixtures/preference_eval_phase4_protocol_v1.json`.

### The comparison story

- **Synthetic track:** Gaussian and Bradley-Terry models plus acquisition
  policies are evaluated against seeded personas with known latent utilities.
- **Human track:** all prediction models receive the same realized evidence
  stream and predict the same standardized measure bank.
- **Acquisition claims:** synthetic comparisons come first. A single person's
  unanswered counterfactual questions cannot establish that one interactive
  policy beat another.
- **LLM claims:** a direct LLM baseline is mandatory so the hybrid must
  demonstrate value beyond prompting an LLM with the transcript.

### Active learning loop

Question selection evolves in three stages, each a shippable step:

1. **Max-variance pair selection** (ships with rename). Pick the pair `(a, b)` with highest posterior std of `u_a − u_b`. Already supported by `get_uncertainty()`. Closes the active-learning loop immediately.
2. **Expected information gain / BALD** (follow-up). Pick the pair whose expected posterior update most reduces total entropy. Tractable under Gaussian/Laplace posteriors.
3. **LLM-generated items targeted at high-variance directions** (dynamic-items mode). Acquisition function picks a *direction* in embedding space with high posterior variance of `w`; LLM generates a new civic-value item whose embedding aligns with that direction; user answers; posterior tightens.

### Uncertainty-aware agent voting

The agent consults the posterior when casting a simulated ballot and always
selects the top-probability option in the evaluation. A small margin is shown
as low confidence rather than converted into model abstention. Targeted
elicitation may reduce uncertainty before a future target is exposed, or in a
separately reported consultation mode; it is not a target-specific escape hatch
in the primary held-out prediction.

### Deferred within demo 2 (do not build yet)

- **LLM-generated vote rationales** — demo polish, low priority.
- **LLM-generated personas** — wait until eval harness demands more electorate diversity.
- **MCMC inference for comparison against VI** — future work note.

All LLM calls live in Python. One framework for prompts, Pydantic output schemas, numerical code, and inference.

## Demo 3: Algorithmic districting (planned)

**Friction it dissolves:** districts gerrymandered to entrench incumbents or favor a party erode the legitimacy of even theoretically-good voting methods. Hand-drawn maps are politically unaccountable; the technology to generate transparent, constraint-driven maps now exists and isn't being used.

**Anticipated technical surface — to be confirmed when scoping starts:**

- **Optimization core.** Frame redistricting as constraint satisfaction: equal population (within ε), contiguity, compactness (Polsby-Popper or similar), respect for political/geographic boundaries, and a fairness target (efficiency gap, partisan-symmetry, or competitiveness). Likely solvers: integer/mixed-integer programming for small jurisdictions; Markov-chain-based ensemble methods (the Mattingly / Duchin school) for the realistic case where exact optimization is intractable.
- **Graph layer.** Census units (blocks or block groups) form a planar graph; districts are connected partitions. Recombination ("ReCom") moves are graph operations.
- **Geo data.** Real shapefiles (TIGER/Line) for at least one demo jurisdiction. PostGIS or in-memory GeoPandas — decide at scoping.
- **Fairness metrics surface.** The portfolio payoff is making the trade-offs *visible*: same units, different fairness objectives, visibly different maps, with metric tables next to each.
- **Reproducibility.** Same seed + same parameters = same map. Ensemble runs report distributional summaries, not single draws.

**Scope locked in.** Specific algorithm: Cohen-Addad / Klein / Young **balanced power diagrams** (arXiv 1710.03358). Full design — interaction model, schema, precompute strategy, build sequence — is in [`prompts/demo-3-districting.md`](prompts/demo-3-districting.md). Headline decisions: 2020 census, tract resolution, House-size range **[435, 11036]** with anchors at the Wyoming Rule (573), Cube Root Rule (692), and the Article I §2 limit of one representative per 30,000 (11,036, the largest House the Constitution allows). Anchor values are computed from 2020 apportionment populations (`apportionment.analysis.house_size_rules`), not typed. Single canonical seed, 50 states only (DC + territories deferred). Precompute per-state results across the apportionment range; runtime path is apportionment (live, sub-ms) plus DB lookup of cached district maps.

**Initial block-resolution prototype:** the Kansas benchmark uses whole 2020 census blocks, permitting tract splits, and postprocesses point-based assignments with `districting/connectivity.py`. Shared-edge adjacency requires disjoint interiors and positive-length shared boundaries; corner contacts are excluded, and zero-population/water blocks are retained. Component repair and boundary-block rebalancing enforce graph connectivity, followed by independent graph and dissolved-polygon validation. The corrected plan is no longer an exact power diagram. Continuous power-cell convexity does not guarantee whole-tract or whole-block contiguity; population balance is generally approximate for indivisible units, and local rebalancing does not guarantee global optimality or preserved compactness. Source/code hashes, final assignments, and move audits accompany the benchmark; initial centers alone cannot reproduce the corrected plan. See [`prompts/kansas-connectivity-benchmark.md`](prompts/kansas-connectivity-benchmark.md). The subsequent national rollout and app integration are described below.

**Reusable graph and anchor benchmarks:** `scripts/district_block_graph_cache.py` keys the offline adjacency cache by source archive hash, ordered GEOIDs, builder hash, topology rule, schema, and Shapely/GEOS versions. Cache hits read compressed NPZ integer arrays and JSON with pickle disabled, validating checksums and graph structure; invalid entries are rebuilt atomically. The benchmark caller verifies and re-extracts the source archive before lookup. `scripts/run_kansas_anchor_suite.py` prepares the graph separately, then runs `scripts/benchmark_kansas_anchors.py` serially in fresh processes for House sizes 435 / 574 / 692 / 1,000 / 11,037, which apportion Kansas 4 / 5 / 6 / 9 / 98 districts. Source, seed, solver settings, and postprocessing settings remain fixed across the suite. Reports distinguish cold graph creation, warm cache loading, solver convergence, rebalancing termination, and map export; population deviations use the fractional resident-population ideal rather than an integer-truncated target. The anchor report is [`prompts/kansas-anchor-benchmark.md`](prompts/kansas-anchor-benchmark.md); individual saved run statuses determine completion.

**Remaining-state block batch:** `scripts/run_state_block_suite.py` queues the other 49 states at House sizes **435 / 574 / 692 / 1,000**, excluding 11,037. Equal state seat counts share one plan (177 distinct state/count jobs). `scripts/district_block_sources.py` verifies official 2020 resident totals and block counts independently of apportionment, records source hashes, and safely acquires/extracts each archive. `scripts/benchmark_state_blocks.py` checks topology before solving, checkpoints progress, and supports validated resume. The user chose strict shared-edge connectivity: disconnected source graphs and unsupported antimeridian topology are reported as exceptions, with no artificial connections. `scripts/state_block_map_export.py` verifies compressed map copies before removing generated raw GeoJSON. Source archives, graphs, assignments, reports, and compressed maps remain cached; regenerable extractions may be removed after a state finishes. Up to two states run concurrently, so wall timings include contention and should not be compared as isolated Kansas benchmarks. The local queue manifest and inspection page are under `.cache/state-block-benchmark/suite-through-1000/`; a queued or running job is not a completed district plan.

**Polygon-part connectivity:** new general-state runs build a separate `scripts/district_block_part_graph.py` cache with one vertex per source polygon part and explicit part-to-block ownership. `districting/part_connectivity.py` keeps assignments/populations at whole-block granularity, permits zero-population topology repairs, and guards both donor and recipient during subsequent balancing. Common block ownership never creates a geometric edge. Local repair may stall without proving infeasibility; independent unsimplified polygon validation remains mandatory. Legacy block graphs and historical benchmark artifacts remain preserved. `scripts/correct_state_block_parts.py` applies the topology repair to saved failed assignments in a **new** output directory, hashes the original files before/after, measures correction separately from the original solve, and regenerates strict map exports. Maryland K19 and Virginia K26 are the regression cases; see `prompts/maryland-virginia-geometry-diagnosis.md` and the correction report linked there.

**Explicit island connections (Rhode Island prototype):** `scripts/benchmark_rhode_island_water.py` runs K2/K3 in new `policies/island-water-v1/` outputs while preserving the original strict exceptions, source archive, national manifest, and connectivity-only witness. `scripts/district_block_island_links.py` builds a deterministic forest of nearest boundary connections between disconnected source polygon-part components, attaching undersized components to eligible larger components without root-to-root links. The current adapter is explicitly limited to Rhode Island. Eligibility uses 99% of the ideal district population for that K; this classifies islands only and does not set solver convergence or claim a final balance guarantee. All water blocks remain included, so distances are between census-coverage boundaries rather than shorelines. Connections name exact source parts, block GEOIDs, endpoints, distances, and provenance; common multipart ownership still creates no edges. The solver and repair use the augmented graph. The optional water-policy map export independently verifies full polygon components and same-district link endpoints, retains physical `strict_validation` separately from `connectivity_validation`, and draws dashed connection lines without modifying source polygons. Default general-state exports remain strictly shared-edge connected. This policy does not automatically resolve larger island systems or antimeridian geography.

**Population-aware island connections (Hawaii prototype):** `scripts/hawaii_population_links.py` evaluates assignments of smaller populated components to original district-sized roots and mergers of those roots. A rational integer-seat allocation must meet the explicit 1% optimistic group-population budget before distance is considered; it is not a guarantee or acceptance threshold for final whole-block balance. The bounded search retains the most compatible original root groups, then chooses the shortest of its deterministic constrained-Kruskal forests. Aggregates of small islands are not promoted into protected roots. Zero-population components remain covered, candidate lines crossing another source component's interior are excluded, and endpoints are verified against unchanged polygon parts. Per-pair local candidate geometry and spherical endpoint lengths replace Rhode Island's narrow local distance assumption, without claiming certified geodesic minima. `scripts/benchmark_hawaii_water.py` runs K2/K3/K4 serially in new `policies/hawaii-water-v1/` directories, preserving strict artifacts and source hashes. These anchors require one augmented source component; separate feasible root groups at higher counts would need explicit per-group solves. Existing solver and independent water-policy polygon validation are reused. Physical connectivity, policy connectivity, population quality, and timing remain separate outcomes.

**Optimizer scaling and failure handling:** the inner balanced-power solve subtracts per-unit constant costs and normalizes geometry and population mass, then returns weights in the original squared coordinate units. Zero-population outliers remain assigned but do not set the objective's scale. Unsuccessful or nonfinite SciPy outputs raise `DistrictingOptimizationError`; center convergence and population balance are still independent metrics. `scripts/benchmark_hawaii_optimizer.py` records a fresh K2 correction under `corrections/hawaii-optimizer-v1/`, preserving the entire original Hawaii water-policy output tree, strict results, source archive, and reports. The water-connection hash, seed, iteration budgets, and connectivity postprocessing remain fixed; normalization and the increased line-search allowance are explicit numerical changes. These offline attempts retain their original provenance; the final catalog selects the accepted plans for the block demo.

**Recorded geographic exceptions:** optional policies supplement physical polygon-part adjacency with explicitly recorded endpoint connections; they never alter source polygons or assign foreign-state territory. Physical and policy connectivity are audited separately, and a link contributes only when both endpoint blocks belong to the same district. `scripts/kentucky_exclave_links.py` verifies the preserved Kentucky Bend diagnosis and selects its recorded exclave edge for K6/K8/K9/K14. That line crosses Missouri land as well as Mississippi River water, so it is labeled an **exclave connection**, distinct from the Rhode Island/Hawaii water policy. `scripts/benchmark_kentucky_exclave.py` uses the fixed optimizer and part-aware repair, with independent unsimplified polygon-plus-link validation. `scripts/run_kentucky_exclave_suite.py` runs fresh processes serially in `policies/kentucky-exclave-v1/`, refusing existing attempts and preserving original strict results. Its comparison is [`prompts/kentucky-exclave-benchmark.md`](prompts/kentucky-exclave-benchmark.md); strict preflight exceptions are not solved-plan baselines.

**New York mixed connections:** `scripts/new_york_recorded_links.py` pins the saved source and diagnostic evidence for Liberty Island's water connection and the New York portion of Ellis Island's exclave connection. Ellis's line crosses New Jersey land as well as water; these kinds remain distinct in the records and maps. Both zero-population blocks attach to the same New York water-block anchor. `scripts/state_block_map_export.py` accepts opt-in `recorded_connections` with per-link kind and geographic evidence, independently validating full polygon connectivity and endpoint ownership. Existing strict, water-only, and exclave-only interfaces retain their meanings. `scripts/run_new_york_link_suite.py` runs K26/K35/K42/K61 serially under `policies/new-york-links-v1/`, preserving strict and diagnostic artifacts and refusing prior attempts. After K26's inner optimizer reached its iteration cap, `scripts/run_new_york_remaining_plans.py` owns only the three unstarted first attempts with unchanged code/settings and a separate manifest; it neither retries K26 nor overwrites the stopped original suite. `scripts/summarize_new_york_links.py` independently checks saved populations, assignments, exports, and provenance for the comparison, keeping numerical failures distinct from accepted plans. These connections do not imply a bridge, travel route, or physical shared edge.

**Controlled inner-budget experiment:** `scripts/benchmark_new_york_budget.py` runs New York K26 under `corrections/new-york-inner-budget-v1/`, preserving the failed mixed-policy tree and its original source hashes. Only the inner iteration limit changes from 300 to 1,000; the seed, tolerances, outer budget, link records, and connectivity repair remain fixed. `scripts/district_optimizer_trace.py` observes existing objective evaluations and accepted iterations through temporary wrappers, adding no objective calls or numerical stopping rules. It records per-pass normalized objective improvement, population diagnostics reconstructed from the existing gradient, iteration counts, and timing in an append-only JSONL file. Objective values are comparable only within a balancing pass. Diagnostic assignments are distinct from the final public-weight assignments and repaired plan; runtime includes tracing overhead. `scripts/summarize_new_york_budget.py` verifies the experiment and presents its traces without treating a budget-limited attempt as a completed district map.

**New York budget anchor extension:** `scripts/run_new_york_budget_anchors.py` owns the separate serial K35/K42/K61 experiments in `corrections/new-york-inner-budget-anchors-v1/`. Each fresh process uses `scripts/benchmark_new_york_budget_anchors.py` and its own preserved 300-iteration baseline; only the inner limit changes to 1,000. The original numerical code, failed policy suite, and completed K26 experiment remain immutable. The launcher refuses duplicate attempts and verifies exited children, terminal reports, settings, artifacts, and preservation before advancing. `scripts/summarize_new_york_budget_anchors.py` compares independently verified outcomes and includes K26 only as a saved reference. Successful inner solves, outer-center convergence, final population balance, physical connectivity, and connectivity under recorded links remain separate findings.

**Florida recorded water plans:** `scripts/diagnose_florida_topology.py` verifies the exact part graph and source populations: main Florida/Keys coverage plus a six-block Dry Tortugas component with 11 residents. `scripts/florida_recorded_links.py` pins the diagnosis, exact boundary candidate and attributed geographic evidence, reruns the unchanged population-aware selector at the actual district count, and adds one recorded water edge without modifying polygons or populations. `scripts/run_florida_water_suite.py` owns serial fresh K28/K37/K45/K65 attempts under `policies/florida-water-v1/`, each using 1,000 inner iterations, the fixed seed, 80 outer iterations and part-aware repair. It preserves the original strict source-topology exception and diagnosis, refuses duplicate attempts, validates terminal reports and stops on operational ambiguity. `scripts/summarize_florida_water.py` independently reconciles populations, compressed maps, endpoint ownership, graph/polygon connectivity, runtime and peak memory. Strict preflight is not a solved-plan baseline; physical connectivity and connectivity with the recorded water link remain distinct. See `prompts/florida-topology-diagnosis.md` and the generated Florida comparison.

**Alaska longitude handling and recorded water plans:** `scripts/alaska_geometry.py` verifies the source and translates positive-longitude whole blocks by −360° into one continuous Alaska frame, preserving original coordinates and part ownership. `scripts/alaska_recorded_links.py` independently verifies the saved diagnosis and selects the same 49 recorded water edges for K1/K2, using the existing population rule's exact single-group specialization when at most one district-sized root exists. It rejects multiple roots; this is not a general replacement for the population grouping search. `scripts/run_alaska_water_suite.py` owns fresh serial attempts in `policies/alaska-water-v1/`: K1 assigns all blocks directly without an optimizer, and K2 uses the unchanged internal-point equirectangular model with 1,000 inner iterations and part-aware repair. Original strict results and diagnostics remain preserved. The national manifest's original K2 exception references K1's preflight report; it is not a separate strict solver attempt. `scripts/alaska_map_export.py` independently validates full polygon coverage and same-district connection endpoints, exports continuous and wrapped coordinates with seam reconstruction checks, and retains the original NAD83 datum. Display seam cuts do not create physical graph components; no WGS84 datum conversion is implied. The viewer draws recorded links and loads county blocks on demand. Physical connectivity, policy connectivity, population balance and convergence remain distinct. See `prompts/alaska-topology-diagnosis.md` and the generated Alaska water benchmark comparison.

**Cached donor connectivity and West Virginia continuation:** `districting/connectivity.py` uses iterative articulation-point caches for connected unit districts, invalidating both donor and recipient after every accepted transfer. `cache_connectivity=False` retains the unchanged traversal reference; candidate ordering, objective, move budgets, and polygon-part guards remain identical. Incompatible post-part-repair unit graphs fall back to traversal. Multipart whole-block removal still requires the separate exact part checks. `scripts/run_west_virginia_cached_balance.py` compares fresh 100-move traversal/cached processes against the preserved diagnostic trace before admitting a larger continuation from the original K3 endpoint. It checkpoints every 500 moves, caps additional moves at 10,000, preserves historical evidence, and independently validates strict polygons and coverage before accepting a new map. Correction time excludes the original numerical solve; cache equivalence, runtime, connectivity, and population quality remain separate findings. The comparison is generated by `scripts/summarize_west_virginia_cached_balance.py` under `corrections/west-virginia-cached-balance-v1/` and `prompts/west-virginia-cached-balance-benchmark.md`.

**Final block-plan anchor catalog:** `scripts/finalize_state_block_catalog.py` joins explicit historical baseline and correction/policy selections for all 50 states at House sizes 435 / 574 / 692 / 1,000 (200 state-anchor combinations, 181 distinct state/count plans). It independently reconciles apportionment with exact rational priorities and uses `scripts/final_state_plan_validation.py` to reread Census DBF populations, verify every assignment and compressed payload, and check full exported polygon connectivity and recorded-link endpoint ownership. Historical source-coverage and graph audits are checked but not rebuilt. It writes a new `final-anchors-vN/` inventory and `prompts/state-block-final-catalog.md/.json`; historical attempts stay read-only. Physical connectivity, policy connectivity, population quality, legacy inner-solver warnings, outer caps, and correction-only runtime remain separate fields. The catalog supplies only the four computed anchors. The block demo uses a separate manifest contract from the preserved historical tract summaries/topology, with explicit anchor selection, recorded links, Alaska longitude frames, lazy county detail, and truthful convergence labels.

## Demo 5: Liquid democracy

**Friction it dissolves:** direct democracy doesn't scale (voters can't research every issue) and representative democracy alienates (one elected agent represents your views on everything). Liquid democracy lets each voter delegate per-topic to whomever they trust, with delegation transitive and revocable. The technology — a maintained delegation graph and a vote-flow algorithm — is straightforward; what's missing is a credible demonstration that it produces sensible outcomes and resists pathologies (cycles, super-delegate concentration, low-participation collapse). Per-topic delegation also needs something to decide which topic a decision belongs to, for each voter's own topics; a small decision model can now do that per question.

**Vision revised (2026-11-14), not yet built.** Direct voting is the reference: a voter's own sincere vote is the best representation of them, and its cost is overhead. Elected representation lowers overhead but costs fidelity through dilution (a representative shared with a whole district) and bundling (one person for every issue). The demo's claim is that liquid democracy removes both at low overhead. It is shown as a comparison of direct voting, a district representative elected by plurality, a personal proxy (the step that separates dilution from bundling) and liquid delegation, on two axes: overhead (share of questions a voter decides themself) and fidelity (share of counted ballots that match the voter's sincere choice, unweighted). Delegates and proxies are chosen from public vote history: agreement on the category's earlier questions as a Beta-binomial posterior, ranked by its lower bound, with fidelity measured only on later questions. The population model is a one-factor spatial model over several issue dimensions with district leans; cross-issue correlation is the key swept parameter. The main experience becomes a research walkthrough over a reproducible benchmark; the account app stays as a companion control center with frozen scope, gaining history-ranked delegate recommendations and a representation scorecard. The machinery below is unchanged. Details, build steps 5 to 8 and open questions are in the design doc.

**Design locked in (2026-11-09).** Full design — routing, election processing, the loop rule, build sequence and open questions — is in [`prompts/demo-5-liquid-democracy.md`](prompts/demo-5-liquid-democracy.md). Headline decisions:

- **Categories are voter-written text** at any granularity ("all things taxes", "the well-being of tree frogs in the Amazon"). There is no shared taxonomy; two voters share a category only when the text is identical after normalising case and whitespace, and a vote moves only under the text its voter wrote. Wordings the decision model judges to be the same thing are counted together on profiles and in suggestions. A delegation is `(delegator, category, delegate)`, with one delegate per category and no weights.
- **Personal proxies in the account.** The Hub switches open votes between topic and personal proxy arrangements. A selected proxy gets every skipped question and each subsequent hop follows a proxy, bypassing topic scores. The browser saves the selected person separately from the topic list. Residents choosing a proxy compare their entire pre-switch record once, counting each question once even when topics overlap. Anyone considering a proxy may choose the viewer if the viewer has a record. The example topic links are separate. The scorecard replays the selection or, if none, the best whole-record suggestion. Switching leaves closed results and direct votes intact.
- **Category routing.** A Jev-style decision model (hosted Jev, pinned to a versioned model id) gives one yes/no probability per (question, category). Code makes the decision: every category the voter has delegated is scored, those below a threshold drop out, a narrower category overrules the broader one it sits inside, and the highest score among the rest wins. If nothing clears the threshold there is no handoff and representative fallback applies unless the voter votes or explicitly abstains. The first person in the chain who has cast a ballot decides for everyone reaching them, including across district boundaries. A future ballot does not stop a chain. An incomplete set of judgments stops topic routing and is flagged separately from a low score.
- **Election processing.** The unit of work is one (voter, question) pair. Residents of a ballot paper's jurisdiction originate the votes; the resolver can be anyone in the network, and each holder applies their own delegations. One voter's questions can end with different resolvers.
- **Resolution in the account (2026-12-13).** `delegation/representation.py` assigns a ballot after graph routing. Direct ballots stop the chain. A missing route, exhausted chain or unvoted loop uses the *original* voter's elected district representative, if they voted in office. Explicit abstention opts out only for the originator and preserves onward routing for incoming votes. Withdrawing a direct vote resumes normal routing. One ballot per voter is counted using `voting/`. For open questions the count is an if-closed-now projection. Display raw routes separately from final deciders. A representative's ballot in office is distinct from personal turnout.
- **Loops.** Reciprocal and longer delegations are allowed, including within one category. Validation previews possible loops. For each question the first direct ballot stops the walk. A repeated person means no ballot was found, so each original voter falls back independently, including voters upstream. The account shows the closing hop and includes incoming votes that a direct ballot would cover.
- **Simulation surface.** A seeded synthetic network (`delegation/simulate.py`): one city of three districts, people outside it who can still be delegates, and two behaviours (keep every decision, or choose delegates by record), compared against direct voting. Concentration (largest share held by one resolver, Gini on effective weights) is reported per question, not limited. The share who keep everything and the categories each considers are assumptions, not data.
- **History and choice by record (updated 2026-12-14).** Port Alder’s 260 past questions (`delegation/data/history_v1.json`) span 34 seeded papers before day -340. The simulation elects district representatives first and keeps office ballots separate from personal turnout. `delegation/advice.py` scores residents and the viewer using the essay’s empirical Bayes method. Count only the chooser’s direct votes on the topic, even for short records. A skipped candidate ballot uses the chooser’s representative. If both skip, count a miss. Fit candidate and representative priors separately on eligible residents. `delegation/record.py` requires the best posterior mean to beat the chooser’s own representative before rounding. Officeholders never delegate. Ties between candidates use a seeded draw, then population order. The app keeps all qualifying links, including mutual choices, in descending order of improvement. Nine authored examples bring topics to the viewer separately. People outside the city have no local record. Anyone trusted by at least three people has a 0.96 base turnout on current papers.
- **Timeline and starting account (2026-11-11, revised 2026-11-12).** Every person has a made-up name and a unique username. The scenario (`delegation/data/scenario_v4.json`) is an invented city, Port Alder, with districts Northside, Harbor and Eastgate. It uses all 68 questions once across twelve ballot papers with opening and closing day offsets from today: eight have closed and are everyone's history, four are open. Delegations are dated: some were made or moved on an earlier day, and each closed paper is resolved once with the network as it stood on the day it closed, so it never changes. The viewer's account opened with four delegations, moved two and added four, and has two past questions they let lapse and two they voted on despite a delegation. Open papers are resolved with whatever the viewer's browser sends and count only the ballots cast so far. Votes are public in this world, which is what makes a profile's voting history possible. A category the viewer writes is judged against the open questions only, and the server asks Jev about at most `DELEGATION_LIVE_DAILY_CATEGORIES` (default 200) new categories a day.
- **Measures, ballot types and turnout (2026-11-12).** A measure is a question with what a ballot paper prints around it: a letter, the official wording, a fiscal note, who placed it and an argument each way (`delegation/data/measures_v3.json`, hand-written). Only its title, summary and option names are shown to Jev. Most are yes/no; two are ranked (counted by IRV) and two take approvals, through `delegation/ballots.py` and `voting/` unchanged. Sincere ballots come from three issue dimensions (public spending, growth and building, reform and regulation) with a lean per district, plus a pull on people who live near a measure's site; residents have home coordinates in the unit square. Not everyone votes: each person casts their own ballot with a seeded chance, high for anyone at least three others delegate to, and the direct count includes just those who turned out. For each unresolved chain the app checks the original voter’s district representative’s separate office ballot before treating it as uncast. All of these numbers are assumptions.
- **Scope cuts.** No tables in the first version, one delegate per category, and no weight caps or ranked backup delegates.

**Router evaluation (2026-11-10, `jev-1.14.0`, `eval/benchmarks/delegation_router_v1/`).** On a synthetic pool of 30 categories and 68 labelled questions, routing at the 0.7 threshold sent 4 of 292 delegated cases to a category the question was not about and kept 21 of 309 cases that had an acceptable category. The pool and labels were written by one author, so these rates reflect the labels as well as the model.

**Nested categories (decided 2026-11-10).** Scores alone do not prefer a narrow category: where a question sat squarely inside one and the voter also held the broad category above it, the narrow one won 17 of 28 cases and the broad one 10. The routing rule therefore lets a narrower category overrule the broader one when both clear the threshold (`delegation/routing.py`). Which categories are nested is asked of Jev, both ways, for categories one voter holds together, and recorded like any other judgment (`delegation/nesting.py`). With the nesting declared in the evaluation fixture the narrow category gets 26 of 28, with no change in the error counts.

**Nesting detection (2026-11-10).** Asked all 870 ordered pairs of the pool's categories, Jev detected 11 of the 14 nested pairs labelled in the fixture and none of the other 856. With the detected nesting the narrow category gets 24 of 28, again with no change in the error counts.

**Category grouping (2026-11-13).** People write one category in different words, so the scenario adds 20 other wordings of 11 pool categories (`wordings` in `measures_v3.json`); a seeded 40% of the people who would hand over a pool category write one of its other wordings instead, and nothing else about the network moves. Each wording is a category of its own for routing, judged against all 68 measures and against every other category both ways (2,940 judgments in 95 requests, recorded under `delegation/data/recorded_v3/`). Two categories are the same thing when the containment question is a yes both ways; a group forms only when every pair in it matches, so no group is held together by a chain (`delegation/grouping.py`). At the 0.7 threshold Jev grouped 16 of the 20 wordings with the category they were written beside, read the other 4 as narrower or broader ("tax policy" inside "all things taxes", "public schools and education" inside "schools and education"), and grouped no two categories written as different things. Groups are for reading the network only: a vote moves under the exact text its voter wrote. One author wrote the wordings, so this is a small check, not a measurement.

**Open:** the nesting threshold. It is 0.7, set before the data was seen; a value near 0.6 would detect 13 of the 14 with no extra pairs, but 14 pairs is a small sample to tune on.

**Deferred:** a delegate-recommendation agent that, given a user's stated preferences (from demo 2's posterior) and observed delegate voting records, suggests delegates per category. This remains the only natural cross-demo composition between demos 2 and 5.

## Demo 6: Expressive ballots (in progress)

`/expressive` compares Colorado's 2022 Proposition 121 yes/no ballot with a
scalar preference curve. The submitted pair joins 99 fixed synthetic voters;
the walkthrough explores all 100 curves and their binary answers, then applies
an equal-weight mean-score rule to the same electorate, first over the original
two rates and then over the full 0–100% range. Declared scores are not measured
wellbeing; treating normalized 0–1 scales as comparable is an explicit modeling
choice, and approval bounds zero scores rather than vetoing outcomes.

The electorate selector sits below the full 100-voter browser (graph, voter strip,
and tally) and before the combine prompt. It is available before the first
combined result. Visitors can change the other 99 voters using three seeded
synthetic presets: broad agreement, polarization, and an intense
minority, or return to the original prepared electorate. Each preset varies
ideals, directional tolerance, and approval bands within authored groups, with
a fixed seed and a versioned fixture ID. Generation never depends on the
submitted ballot or an aggregate winner. The optional comparison
request `scenario` defaults to `prepared` and is echoed in the response. A switch
preserves the submitted curve and explicit yes/no answer (including any conflict
between them), updates the entire electorate and its results together, and keeps
an already-open combined view open. Combined outcomes remain hidden until the
visitor chooses to combine the ballots. Draft ballot edits remain separate until
resubmitted. Interpretation stays with the combined results, must follow the
returned results, report ties and unchanged outcomes honestly, and describe
minority intensity as declared score differences and narrower tolerance rather
than measured interpersonal welfare.

The current demo ends after the tax results and takeaway. Budget-allocation,
spending-package and schedule examples are paused; do not append them or add
placeholder sections. A companion blog on the theory and trade-offs is separate
future authoring work. `expressive/` owns the numerical rules and synthetic
electorate; the UI owns interactive presentation. This demo has no database
tables or persistence: ballot state stays in the browser and API calls are
stateless.

## Cross-demo: Evaluation harness (`eval/`)

Proper ML evaluation, reproducible seeds, held-out splits. Each demo contributes its own metrics:

- **Demo 1 — voting methods:** social welfare metrics (e.g., Borda-score of winner, Condorcet efficiency across simulated elections), and sensitivity of outcome to method choice given a fixed electorate.
- **Demo 2 — synthetic preference models:** held-out latent-direction log
  score, accuracy, one-coordinate binary Brier score, reliability, Kendall
  tau-b curves, and first-threshold-attainment summaries.
- **Demo 2 — human measure prediction:** prequential option log loss,
  high-confidence delegated error with risk/coverage, calibration,
  generalization gaps, test-retest stability, and secondary ballot-format
  fidelity.
- **Demo 3 — districting:** ensemble-based fairness comparisons (where does a proposed map sit in the distribution of ensemble maps?), efficiency gap, compactness scores.
- **Demo 5 — delegation:** the router's false-delegation rate against coverage across thresholds; the frozen frontier benchmark (liquid minus representative fidelity across the turnout dial, the overhead gate, the attendance frontier and robustness sweeps, `eval/benchmarks/delegation_frontier_v1/`); then the share of votes delegated, super-delegate concentration (largest share, Gini on effective weights), and outcome divergence vs. direct voting.

## Reproducibility (first-class invariant, applies to every demo)

Every demo must be verifiable by anyone who clicks. Every stochastic operation is seeded:

- **Voting method tiebreaks** — each method takes an injectable tiebreak; default is `random_tiebreak(seed)`, not unseeded `random.choice`.
- **Electorate generation** — sampling from preference distributions uses a seed stored on the `electorate` row. Regenerating the same electorate_id produces byte-identical voters.
- **Resolution runs** — `(measure_id, electorate_id, method, seed)` is the cache key. Given the tuple, the result is deterministic. Demos that introduce additional state (e.g. demo 5's delegation snapshot) extend the cache key accordingly.
- **LLM calls** — `temperature=0` for rationales and structured outputs; use the `seed` parameter where supported (OpenAI). Cache responses keyed on the full prompt.
- **Preference model inference** — RNG for MCMC / variational fits is seeded and recorded.
- **Districting ensembles (demo 3, when built)** — the MCMC chain seed and parameter set are part of every reported result; an ensemble run is identified by `(jurisdiction_id, params_hash, seed, n_steps)`.
- **Delegation-graph simulations (demo 5)** — graph generation seed and any random delegation-strategy seeds are recorded on the run.
- **Decision-model judgments (demo 5)** — hosted Jev is pinned to a versioned model id and is not repeatable to the last digit. Every judgment is recorded, resolution reads only recorded judgments, and the judgment snapshot hash is part of the run key. This is demo 5's one documented non-deterministic input.

If a change breaks determinism (e.g., switching to an ungrounded LLM call), document the non-determinism explicitly and justify it.

## FastAPI quality bar

The API is visible in the portfolio; treat it as product surface.

- **Layering:** `api/routers/` (HTTP only, request/response validation) → `api/services/` (orchestration) → domain packages (`voting`, `preferences`, ...). Routers never contain domain logic.
- **Schemas:** Pydantic models for every request and response. No `dict[str, Any]` on public surfaces.
- **OpenAPI:** keep `/docs` curated — tag routes, write summaries, include example payloads. This is part of the portfolio.
- **Errors:** explicit HTTP codes with Pydantic error envelopes. No leaking `"Is the Python API running?"` strings to clients.
- **Testing:** pytest + `httpx.AsyncClient` for route tests; domain tests don't touch the HTTP layer.
- **Type completeness:** `mypy --strict` clean on `api/` and domain packages.

## Web app patterns

- **Server Actions** — all mutations. Return `ActionResult<T>` = `{ isSuccess, message, data? }`. Mutations call `revalidatePath`. Queries import from `db/queries/`; never call queries from client components.
- **Methods read-only calculations** — browser requests use abortable `fetch` through `lib/methods-client.ts` to `/api/methods/profile`, `/api/methods/atlas`, and `/api/methods/atlas/point`. These thin Next routes call the existing validated actions and return their `ActionResult<T>` envelope; Python remains the numerical authority at `/api/voting/...`. Keep this transport separate from Next's serialized client Server Action queue so a stalled request cannot block a retry. Bound both response headers and JSON bodies, cancel superseded requests, and preserve the user's edits and the static examples on failure.
- **"Not found" is not an error** — return `{ isSuccess: true, data: null }`, not `{ isSuccess: false }`. The action result envelope is for infra failures, not expected empty states.
- **Forms** — React Hook Form + Zod. Validate at form boundary AND at server action boundary (defense in depth).
- **JSONB columns** — always Zod-validate on read. Drizzle types JSONB as `unknown`; don't cast away with `as unknown as T`.
- **Path alias:** `@/*` maps to project root.
- **Style:** Tailwind CSS 4, shadcn/ui (new-york), dark mode via class strategy.

## Commands

```bash
# Web
npm run dev             # Next.js on :3000
npm run build
npm run lint
npm run db:generate     # drizzle-kit generate (inspect SQL before applying)
npm run db:migrate      # drizzle-kit migrate

# Python
source venv/Scripts/activate     # Windows Git Bash
pip install -r requirements.txt  # single consolidated requirements file
pytest                           # all tests across voting/, preferences/, api/, ...
npm run api:dev                  # starts FastAPI on :8000

# Run everything
npm run dev:all                  # web + api concurrently
```

Database URL from `.env.local` (see `drizzle.config.ts`). Python API URL from `VOTING_API_URL` (default `http://localhost:8000`).

## Build phases

Demos progress on independent tracks. Cross-cutting infra (shared schema, FastAPI shell, eval harness skeleton) is its own track.

### Cross-cutting infra

**Done:**
- Web shell: Next.js App Router, Drizzle schema scaffolding
- Proposals removed: tables, queries, actions, components, and form deleted; migration `0004_optimal_mystique.sql` drops the 5 proposal tables + enum
- Unified API: single FastAPI process at `api/` with `/api/voting/*` and `/api/preferences/*` routers on :8000; consolidated `requirements.txt`; `npm run dev:all` runs web + api concurrently
- `eval/` fixed-bank harness: seeded held-out splits, deterministic trials,
  synthetic personas, response-model robustness scenarios, and parameter
  sweeps
- Human-measure Phase 1: strict versioned contracts, an eight-domain
  development fixture, canonical content hashes, and leakage-boundary tests
- Human-measure Phase 2: leakage-safe model adapter boundary, synthetic
  prequential replay, option and delegated-risk metrics, and an allowlisted
  publication-candidate serializer

**Next:**
- Seed-plumb all stochastic operations for the reproducibility invariant
- Extend `eval/` with one baseline metric for demos 1/3/4 as they mature
- Add a top-level navigation surfacing the demo set (`/methods`, `/preferences`, future `/districts`, `/liquid`)

### Demo 1: Voting methods comparison

**Done:**
- Voting package: plurality, approval, IRV, Borda, Ranked Pairs, Score, Quadratic — all with injectable tiebreak, abstention support, typed result classes, full test coverage. Review changes with `.claude/skills/voting-package-conventions/` and `.claude/skills/voting-method-correctness/`.
- Ballot-measure schema: tables `ballot_measure`, `measure_option`, `measure_topic`, `electorate`, `resolution_run` (cache key `(measure_id, electorate_id, method, seed)`); enums `ballot_type`, `measure_status`, `measure_source`. Migration `0005_green_mandrill.sql`. Schema only — no queries/actions/UI persisting yet.
- User-facing rename: demo route `/elections` → `/methods`; corresponding `lib/`, `components/`, `actions/`, `types/` renames. TS types `ElectionMethod`/`ElectionScenario`/`ElectionDemo` → `VotingMethod`/`MethodScenario`/`MethodDemo`. Voting-result type names (`ElectionResult`, `IRVResult`, etc.) kept — they are the canonical voting-theory term.
- Instrument slice A (`prompts/demo-1-methods-instrument.md`): methods default to a seeded `random_tiebreak()`; Ranked Pairs orders equal-strength victories by a candidate priority drawn from the injected tiebreak, only when their order could change what locks, and sets `tiebreak_applied` only then (recording `tiebreak_priority`); canonical anonymous `RankedProfile`; single-profile criteria (`pairwise_counts`, `majority_winner`, `condorcet_winner`, `condorcet_loser`) in `voting/criteria/`.
- Instrument slice B: profile transformations in `voting/criteria/`; an exhaustive three-candidate paradox search in `voting/search/` (decisive outcomes from the reference methods, winner tables for consistency, `certify()`); `python scripts/build_methods_artifacts.py` writes certified minimal specimens for 4 ranked methods x 8 criteria, the tour presets, and a manifest to `public/data/methods/`.
- Instrument slice C: `POST /api/voting/profile/resolve` (router `api/routers/profiles.py`, schemas `api/schemas/voting.py`, service `api/services/profile_resolution.py`) resolves a ballot-type-tagged anonymous profile under plurality, IRV, Borda and Ranked Pairs, returning winners, decisiveness, every tie the seeded tiebreak settled, method traces, the pairwise matrix and single-profile criteria; typed client `resolveProfile` in `lib/methods-api.ts`.
- Instrument slice D: `/methods` is the instrument (`components/methods/instrument/`). The electorate is voter types on 0–10 utility tracks (order = ranking, spacing = intensity; `?p=` links); a ballots panel shows the five ballots each type casts; seven method channels grouped by ballot, with single-profile criteria; steppable traces with the lab's method descriptions (overclaims corrected); and a tournament graph. Ballot models live in `voting/ballot_models/` (`BallotModel` interface, `sincere-v1`, `UtilityProfile`); the endpoint accepts `"ballot_type": "utility"` profiles and runs all seven methods. Drafting-table identity (`.methods-instrument` tokens in `app/globals.css`, Instrument Sans + JetBrains Mono, a five-candidate palette validated for light and dark). Presets are voter types whose full endpoint responses live in `public/data/methods/presets.json`; edits go through `resolveProfileAction`, debounced and cached, with an offline fallback. IRV now iterates candidates in candidate order, so its rounds no longer depend on string hashing.
- Instrument slice E: the paradox gallery (four ranked methods × eight criteria) opens each certified specimen in the instrument with a before/after banner; cells no specimen settles carry a proof or citation (`lib/methods/gallery.ts`). A six-step tour (`lib/methods/tour.ts`) loads presets and specimens. `specimen-resolutions.json` holds every specimen profile resolved at build time, so the tour and gallery need no API; `?s=`/`?v=` links render on the server. `/methods/lab` redirects to `/methods` and the lab UI is removed (the Python `/api/elections` routes remain, unused by the web app).
- Instrument slice F: rated gallery rows. Approval, score and quadratic voting are searched over 18 voter types (each ranking with its middle candidate at 25, 50 or 75) whose ballots sincere-v1 casts (`voting/search/rated.py`, a matrix-total kernel tested against the reference methods; utility transformations with exact clones in `voting/criteria/utility_transformations.py`); `certify()` re-resolves every rated specimen, and specimens record `ballot_type` and `ballot_model`. The gallery shows all seven methods in two groups, with proofs for the rated passes and one open cell (quadratic participation); rated specimens load with their utilities as found. Quadratic totals now follow candidate order, so its traces and the built artifacts no longer depend on string hashing.
- Instrument slice G: the atlas, Yee's spatial diagrams for all seven methods, as a section of `/methods`. Each cell of a 64 × 64 grid is the same cloud of 95 voters (19 voter types on a sunflower spiral, spread 0.16) centered there, with utility linear in distance (`voting/spatial/`); the reference methods count every cell exactly as the instrument would, with identical ballots counted once. Condorcet, least-distance and disagreement reference maps; tie cells drawn lighter and counted apart in area shares. `POST /api/voting/atlas` recounts a dragged layout, `POST /api/voting/atlas/point` resolves one cell for the instrument, and five curated layouts ship in `public/data/methods/atlas.json`, with tests holding each caption's claims to that file.
- Instrument slice H: the methods simulation. `voting/spatial/sampling.py` draws seeded two-dimensional spatial elections (candidates, then voters, from one standard Gaussian) as utility profiles, and `voting/spatial/counting.py` (`ProfileCounter`, now shared with the atlas) counts them exactly as the instrument does. `python -m eval.run_methods_simulation` runs 10,000 elections each with 3, 4 and 5 candidates and 101 voters, seeded per election, and writes `eval/benchmarks/methods_simulation_v1/` (config, per-election rows, a summary with 95% Wilson intervals, provenance, README) plus `public/data/methods/simulation.json`. An "At scale" section on `/methods` shows Condorcet efficiency and pairwise disagreement, with a table view of every number.
- Instrument slice I: demo 1's home card (`components/home/methods-card.tsx`) in the instrument's drafting-table identity. The atlas's hub layout steps through the seven methods' maps on hover or focus (in view on touch screens; held on plurality under reduced motion) beside a list of D's outright share under each, read and downsampled from `atlas.json` on the server (`loadHomeCardAtlas`). The atlas's map renderer moved to `components/methods/instrument/map-canvas.tsx`, and the showcase cards share their motion hooks (`components/home/card-hooks.ts`).
- Instrument slice J (the 2026-10-23 revision): `/methods` is six slides in a horizontal scroll-snap carousel (`slide-deck.tsx`: Ballots, Seven counts, Head to head, Paradoxes, Atlas, At scale; arrows, dots, a tablist with arrow keys, swipe, `?section=` links), and "Try it yourself" pulls the instrument up as a bottom sheet (`playground.tsx`, `?play`; `?p=` links open it). The playground offers starting points and count steppers (`voter-counts.tsx`); the full editor sits in an Advanced controls drawer, right on large screens and bottom on phones, with the counts kept in view. The slides and the playground share one electorate (`use-electorate.ts`). The tour is retired; its cases return as slide examples in K and L.
- Narrative slices 1–4 (`prompts/demo-1-methods-narrative-proposal.md`): each slide's title is the claim its graph proves, with a takeaway and a transition; the counts and head-to-head claims are written from the shown electorate (`lib/methods/claims.ts`). Slides run Seven counts, Head to head, Ballots, Paradoxes, Atlas, At scale; the page opens on center squeeze; example chips with per-slide notes replace the electorate bar, each slide with its own examples: two authored presets join the two (a consensus, and three ballot shapes whose voter types share one ranking and differ only in strength). The footer is a closed "Methods & provenance" disclosure. Dense detail sits behind disclosures: each method's background and its smallest gallery failures (linked to their specimens), the gallery's search notes, and each atlas layout's secondary claims.
- Walkthrough slice 1 (`prompts/demo-1-methods-walkthrough-proposal.md`): `/methods` is four chapters of steps (`lib/methods/sections.ts`, `step-deck.tsx`): chapter tabs, a step counter, arrow keys outside controls, and `?step=` links (old `?section=` links resolve). From 1024px wide each step is sized to the window; the page title shows only on the first step. Steps 1.1 Ballots, 1.2 Head to head, 2.1 the comparison, 3.1 the gallery, 4.1 the atlas, 4.2 at scale hold the earlier slides until slices 2–4 replace them.
- Walkthrough slice 2: chapter 1 is 14 steps on the center-squeeze preset (`lib/methods/walkthrough.ts`, `walkthrough.tsx`): the voters on their 0–10 scales, each ballot for every group with its scale, each count with its trace, rule and a scoreboard of winners so far, and a head-to-head step defining Condorcet winner and loser before Ranked Pairs. Step copy is written from the preset's stored resolution; every step fits at 1280×720.
- Walkthrough slice 3: chapter 2 is a compact seven-count comparison of center squeeze and a step switching between center squeeze, consensus and the majority cycle beside the head-to-head graph; chapter 3 groups the eight criteria in plain words, tells three gallery specimens as before / change / after stories (`lib/methods/stories.ts`, counts loaded on the server), then shows the gallery, with an opened specimen in the table's place.
- Walkthrough slice 4: chapter 4 shows one simulated election in the plane (`public/data/methods/samples.json`, written by the artifact builder from `eval/methods_simulation.py` and tested against `elections.csv.gz`), the atlas on one screen, disagreement with one cell read aloud, and Condorcet efficiency. All 25 steps fit at 1280×720.
- Walkthrough revision: from 1024px wide `/methods` is a slide stage of a fixed design size (1240×700: the title row, a top-aligned chapter rail with the current chapter's numbered steps, one fixed step box, and previous/next naming their steps under it) scaled as a whole to the window; every step is laid out at the design size, so nothing moves between steps. Small screens keep a flowing deck with a chapter menu. Ballots, traces and the voters step draw larger on their steps.
- Design pass: a dark hero states the thesis from the center-squeeze preset's saved results (three method calls, three winners) above a dark sticky section nav. Each section opens on a tinted band (the Emerald Sapphire Daybreak pastels, surfaces only) with a large numeral and one small figure from its own data, its body carries a muted version of the same tone, and its parts carry numbered subheads (02.1, 03.1, ...). The code inspector (`lib/methods/code-listing.ts`, `code-view.tsx`) merges each method's stage excerpts into one listing in file order with folded gaps, keeps only the current stage's lines in color, slides a red marker to the driving line, scrolls the editor rather than the page, and annotates lines with values read from the saved trace. The playground no longer repeats the selected method's trace; "Trace this count" opens it in the inspector. On phones the method picker is one swipeable row, code wraps under its own indent, band figures are hidden, the turnout story drops its reserved height, and the disagreement matrix uses short labels. Candidate colors are unchanged; the palette rules are in `prompts/demo-1-methods-instrument.md`.

**In progress (this branch):**
- Demo 3 districting shell with apportionment-driven seat counts

**Next:**
1. Continue the `/methods` revision with slices K and L of `prompts/demo-1-methods-instrument.md`: each slide's explainer and examples.
2. Replace curated method scenarios with persisted `resolution_run` rows when the demo needs saved runs
3. Add ballot-measure queries/actions only when a portfolio demo has a concrete persisted workflow for them

### Demo 2: Agent voting via preference models

**Done:**
- Preferences question bank, elicitation engine, typed `Evidence`, and
  serialization upgrades
- `GaussianLinearUtilityModel` and `BradleyTerryLaplaceModel`
- Random and max-variance acquisition policies
- Fixed-bank synthetic model/acquisition evaluation
- Bounded synthetic reference benchmark: 1,080 trials across two models,
  three acquisition policies, and three response scenarios; full generated
  utilities/results, learning curves, endpoint spread, paired method differences,
  and latent-direction reliability in `eval/benchmarks/synthetic_v1/`, with
  numerical and figure provenance from `eval/run_synthetic_benchmark.py` and
  `eval/plot_synthetic_benchmark.py`. This is fixed-item latent-
  ordering evidence, not human ballot accuracy or production calibration.
- Pydantic contracts for standardized jurisdiction, measures, evidence,
  predictions, participant responses, ontology versions, and evaluation runs
- Eight-domain non-held-out development fixture plus deterministic manifest CLI
- Deterministic human-measure session runner with zero-evidence,
  post-onboarding, post-wave, and immediate pre-answer snapshots
- Uniform-prior baseline, scripted test double, primary log-loss and
  risk/coverage metrics, stable/tentative slices, and unsupported-delegation
  accounting
- Aggregate-only public artifact serializer with planted-sensitive-data tests
- Participant-blinded source capture, exact tracing, and locked independent
  review for the 48-measure bank, with eight participant-safe review summaries
- Phase 3C retest registry approved at all 12 exact hashes, with the final
  reviewer-provenance ledger, six-wave plan, and execution bundle frozen
- Phase 4A public architecture and six-arm comparison protocol frozen
- Phase 4B provider-neutral interviewer tools, constrained actions, exact
  caching/audit bindings, fixed-sequence baseline, and deterministic test
  doubles
- Phase 4C confirmed conversational evidence plus participant-governed fixed
  and expanding ontology lifecycles
- Phase 4D v2 prediction/run contract slice: exact input and component
  bindings, normalized option probabilities separated from complete rich-
  ballot actions, common-cutoff validation, and compatibility with the v1
  presentation/response execution surface
- Phase 4D classical readout slice: exact fixture/packet/ontology-bound
  authored stance maps, Gaussian and Bradley-Terry posterior replay, common
  uncertainty-aware probability coupling, deterministic five-format ballot
  actions, and a validated public development map
- Phase 4D provider readout slice: content-addressed provider-neutral direct-
  LLM and fixed/expanding hybrid requests, recomputed posterior projections,
  active admitted-dimension inputs, deterministic test doubles, private cache
  boundaries, and exact snapshot rebuild validation
- Phase 4 semantic-map review precommitment: packet-and-ontology-only inputs,
  coarse ordinal positions and primary/secondary importance, deterministic
  centered weights, restricted path-bound rationales, a locked independent-
  review prompt, final-map output confinement, exact approvals, run-level
  approved-mapper provenance, and participant-safe aggregate summaries

**Next, in order:**
1. Review and publish the synthetic reference benchmark and its reproducible
   curves. The metric-correction commit is `d47f605`.
2. Connect one real fixed-posterior-to-ballot user journey using public
   development material, then attach conversational evidence confirmation.
   Keep the illustrative web scoring distinct from the research posterior.
3. Before another paid qualification, declare and review any bounded-repair
   or scored-robustness amendment. These are proposals, not implemented rules.
   Preserve the existing no-winner outcome in
   `eval/review_summaries/qualification_attempt_receipt_v2.json`.
4. Finish deployment/model/evaluation freezing before the held-out case study;
   keep blind evaluation separate from target-aware companion consultation.
5. Execute the six blinded waves and 7-14 day retests only after that freeze.
   The 48-measure bank, retests, and semantic map are already reviewed.
6. *(Deferred)* LLM-generated vote rationales and personas

### Demo 3: Algorithmic districting

**Status:** Apportionment, national/state map UI, and cached tract-based plans are implemented. Design doc at [`prompts/demo-3-districting.md`](prompts/demo-3-districting.md). Kansas has a separate offline census-block benchmark with shared-edge repair, connectivity-preserving population rebalancing, independent validation, and lazy county-detail map exports; it does not replace the app's tract artifacts. Results and limits are recorded in [`prompts/kansas-connectivity-benchmark.md`](prompts/kansas-connectivity-benchmark.md).

**Next, in order:**
1. Add methodology writeup page explaining the algorithm, constraints, seed policy, and limits of geometric fairness.
2. Precompute pipeline for one state end-to-end.
3. Scale precompute to all 50 states across cap range [435, 1000].
4. State detail page with real district polygons + metrics (Polsby-Popper, population deviation, edge count).
5. *(Deferred)* Additional House-size block plans, live seed regeneration, DC/territories, cross-demo composition with methods.

### Demo 5: Liquid democracy

**Status:** All four build steps are done and the page has been rebuilt as an account (delegation graph, votes, profiles). The measures and the viewer's past are authored; other people's votes and delegation changes are seeded. Design doc at [`prompts/demo-5-liquid-democracy.md`](prompts/demo-5-liquid-democracy.md).

**Research protocol (2026-11-16).** One hypothesis, H1: at comparably low civic overhead (liquid's mean overhead at most 10% of questions), liquid delegation with delegates chosen per category from public vote history represents voters more faithfully than single-member district representation elected by plurality. Primary outcome: per-voter fidelity of liquid minus the representative, paired across seeds with a confidence interval; falsified if the interval includes or lies below zero under the primary population. Liquid's acceptance level is fixed from history-period overhead only. The personal proxy stays as exploratory explanation; belief structure, history length and district count are robustness sweeps; party-cue causation, router error and design variants are out of scope. The primary population is a K = 6 multidimensional probit item response model fitted to the CES 2024 Common Content (`delegation/data/beliefs_ces2024_v2.json`, drawn by `delegation/comparison/beliefs.py`; positions conditioned on real districts, topic distributions aligned for wording direction, both corrections from the pre-freeze validation checks in `scripts/validate_beliefs.py`); the one-factor model is the structural robustness sweep. Amendments after a disclosed pilot: resolvers, including the representative, vote at one office-holder rate (primary), with ordinary delegate turnout co-reported and the break-even resolver turnout as a secondary outcome; per-topic agreement borrows strength from the whole record; the history is one Congress of contested substantive roll calls (50 per topic) and the office-holder rate is 0.96, both from Voteview (`scripts/voteview_house_rates.py`); the per-voter fidelity distribution is reported. Details in the design doc.

**Pre-freeze review (2026-11-17).** An external review found a bug in the 10% overhead selector (early exit and bisection assumed overhead falls steadily with acceptance; loops break that), so the rule now checks every distinct level with an exact per-topic resolver verified against `graph.resolve_question`, and `compare` is the calibrated protocol entry point (`compare_fixed` is exploration only). Decision rule corrected: an interval wholly above zero supports H1 (meaningful at δ = 0.02), wholly below is evidence against, crossing zero is inconclusive; seeds by a precision rule (half-width ≤ 0.005, batches of 10, 20 to 200); infeasible cities included and flagged. A declared decomposition separates sharing (matched three-candidate arms: plurality on record against each resident's own pick), broader choice (proxy) and topic specialisation (liquid against proxy at matched overhead, margin Δ = 0.02). Every arrangement reports matching, contrary and no-ballot shares, kept against resolved fidelity, resolver attendance and lifecycle overhead; uneven agendas and a combined stress case are declared sweeps. Validation corrected (118th-Congress districts for the House check, topic-matched weights for the CES 2022 hold-out, which is development evidence) and a real-data selection test added (`scripts/validate_selection.py`).

**Second review (2026-11-18).** H1 is now gated on the overhead condition (assessed only if at least 95% of cities meet the 10% cap; otherwise "overhead condition not met"), and direction and practical size are reported as separate verdicts. Seeds follow Stein's two-stage rule (N fixed from the first 20 seeds' standard deviation only, exact coverage, cap 200) instead of a sequential stop. Ties between equally ranked candidates are broken by a seeded voter-candidate key, not row order, which had concentrated tied choices on the first district. The decomposition gains a participation step (`district_choice_voters`), so sharing and choice by non-voters are separate contrasts that sum to liquid minus `representative_by_record`; that arm maintains zero delegations. `compare` reports loop membership and the H1 and specialisation differences split over liquid's kept and resolved pairs. The inverse-Wishart prior scale was corrected (prior means 0.9 I and 0.1 I, as documented) and the fit regenerated; the CES 2022 check now uses the fitted population covariance; the pooling diagnostic is reported as a sensitivity, not an attribution. The real-data selection test averages over tied candidates, scores every method on the same 485 residents, and reports city-level and two-way intervals.

**Third review (2026-11-18).** H1's direction stands only when the all-city interval and the interval over cities meeting the cap agree; any disagreement, opposite signs included, is inconclusive. The specialisation contrast is gated on the per-city intersection of both arms meeting the cap. Primary cities come from a pinned namespace (seed 1,000,000,000 + position), disjoint from every development seed. These rules, the Stein two-stage count and interval, and the verdict categories are code in `delegation/comparison/protocol.py`. The proxy step is reported as a combined effect (pool, onward delegation, threshold keeping, resolver floor). Resolver attendance is read from each person's own cast ballot, and overhead counts anyone deciding for others; both differed only for a candidate whose own vote goes to the election winner. The platform and record elections share tie-break draws, acceptance 1 is a selectable level, and the CES selection check scores its election by exact randomized-plurality winner probabilities.

**Fourth review (2026-11-18).** Practical size is labelled for all cities and for cities meeting the cap, and a size is claimed only when the two agree, so cities over the cap cannot carry a two-point claim alone; each interval is labelled gain ≥ δ established, gain < δ established (upper end below δ), or unresolved with the estimate's side, so an interval that still contains δ is never called "below delta". `Outcome.cast` now marks only ballots actually cast by people who decide a question, and the CES selection check's metadata describes its whole-ballot randomized election.

**Robustness sweeps declared (2026-11-18).** `delegation/comparison/sweeps.py` declares every sweep point before any primary city is simulated: history 10/20/100 per topic, 2 and 10 districts, within-topic spread ×0.5/×1.5, an evaluation agenda with one topic 2× or 4× heavier (4× is a stated stress value, not measured), belief structure on a structural population matched to the CES fit (cross-topic correlation 0, 0.4, 0.87 CES-matched, 0.95, and two blocks of four at 0.87 within and 0.2 across, via a new block factor in `population.py` that leaves one-axis cities unchanged), and the stress case. Each point runs on the first 48 primary-sequence cities (six complete topic rotations) under both turnout conditions; what a shared position holds fixed is stated per family (district counts and the structural generator compare generated cities, not one city). The A2 break-even grid starts at the 0.30 ordinary-turnout plateau and reports a grid bracket, a labelled interpolation and pointwise intervals, with no interval claimed for the crossing.

**ODD description written (2026-11-18).** `prompts/demo-5-odd.md` describes the comparison model in the ODD form (Grimm et al. 2020): purpose and the validation patterns, entities and scales, the schedule, design concepts, initialization with every parameter labelled measured, fitted or stated, input data, and the submodels from beliefs to measures. The design doc's research protocol remains the analysis plan.

**H1 restated as a turnout threshold (amendment A6, 2026-11-18).** Citizen turnout had been uniform on [0.3, 0.9] with nothing behind it, against Geneva's register (about 10% never vote, about 10% always vote, mean 0.43–0.49 per vote). Turnout is now a dial (`turnout_mean`, logit spread calibrated to the register; `turnout_mean=None` keeps the legacy uniform for development results). H1 estimates the mean turnout above which liquid's fidelity stays at or above the representative's (`protocol.threshold`: sustained crossing over `TURNOUT_GRID`, city bootstrap, overhead gate where liquid is claimed ahead) on a fixed 200 cities. Stein's rule is withdrawn. Delegates vote at their own rate on the dial, and the representative at 0.96. The main figure is the frontier of delegate attendance needed at each turnout level (`sweeps.FRONTIER_FLOORS`). Every sweep point reports how the threshold moves, and engagement spread (1.0, 3.0) is a new family. Light-record residents are reported apart. The Swiss mean of 0.45 is a reference marker, not an assumption.

**A6 review fixes (2026-11-19).** `compare` defaults to `DIAL_TURNOUT` (delegates at their own rate); `SYMMETRIC_TURNOUT` is the old 0.96-floor condition, now a frontier row. Office holders (representatives and matched-arm candidates) vote at exactly 0.96, not max(own, 0.96). The turnout spread is 2.81, calibrated to Sciarini et al. (2016) Table 1 (ten ballot days: 20.2% never, 15.9% always at mean 0.493), and attendance clustered by ballot days of three is a sensitivity point. A resident with no recorded ballot keeps everything instead of delegating by tie-break lottery. The threshold is a strict sustained lead with exact signs, read on the all-city and cap-meeting curves, with the higher taken. Its 95% confidence set comes from a simultaneous max-t bootstrap band over both curves (covering a zero plateau in 248 of 250 runs, against 122 for the old percentile interval). Rotating-agenda sweep points resample within heavy-topic strata.

**Second A6 review fixes (2026-11-19).** `threshold` takes signed match counts with `pairs` (voter-question pairs per city), so signs are exact and intervals are in fidelity units. Cap-meeting levels with no cities are unobserved: no interpolation from an unobserved lower end, and an unobserved top is "overhead condition not met at the top of the range". A shared bracket reports the later interpolation. Reversals are flagged on both curves. In the band, a resample with a moved mean and zero spread counts as an infinite deviation, not zero (sparse example covered 476/500, plateau 248/250). The frontier (`protocol.frontier_reading`) uses H1's strict two-curve criterion and is labelled Figure 2, separate from the H1 threshold (Figure 1). Empty records are reported separately from light records.

**Third A6 review fixes (2026-11-19).** The threshold's band is a true bootstrap-t: each resample is studentized by its own spread, and every mean is computed from signed-count totals (an exact tie stays zero). The −196/−199 sparse examples cover 473/472 of 500, the plateau 248/250. Zero-spread levels are reported as a stated limit. `(curve reverses)` is appended to any verdict. A frontier interpolation of exactly 0 marks a tie at floor 0, not a lead; only the status "leads at the lowest floor" is a lead there.

**Fourth A6 review fixes (2026-11-19).** The balanced sweep points' curves use fixed topic weights and within-topic variance, in the sample and every resample (stratified sparse example 288/300). A lone city in a stratum or on the cap-meeting curve has an undefined spread, and a moved mean there is an infinite deviation. The confidence set is labelled nominal 95% with approximate coverage throughout, because a rare outcome missing from a sample cannot be recovered whatever the sample's spread; `zero_spread_levels` flags only the degenerate case.

**Fifth A6 review fixes (2026-11-19).** Both threshold curves are ratios of exact count totals to a city count, so the cap-meeting curve at balanced sweep points is the compliant cities' total over their number, the primary's quantity, with a stratified ratio-estimator standard error. Whether a resample's mean moved is decided exactly on totals, so rounding cannot make an unmoved resample infinite. A topic whose residuals are identical has exactly zero variance, so float centring (~1e-17) cannot route a moved mean past the exact check (eighth review).

**Benchmark runner (2026-11-19).** `delegation/comparison/runner.py` with `scripts/run_liquid_benchmark.py` (`smoke`, `primary`, `sweeps`, `analyse`) runs each city at every dial level in one task (frontier recounted from the same calibration for primary cities). It records signed match counts, pairs, cap flags, calibration and measures, checkpoints to `records.jsonl` and resumes. Its manifest binds a run to one commit (primary and sweep runs refuse a dirty checkout), and verdicts are read through `protocol.py` into `report.json`/`report.md` under `.cache/liquid-benchmark/<run>/`. A weak per-population agreement cache (`arrangements._AGREEMENTS`) cuts a city level from about 41 s to about 18 s with unchanged results: primary about 45 min, sweeps about 3½–4 h on 14 workers. Runner review (2026-11-19): each city is an atomic strict-JSON file under `cities/`, a lock stops shared directories, failed workers keep finished cities, the manifest also binds the uncommitted-diff hash and SciPy version, and analysis validates the exact declared cities, seeds and levels, its mode and its code revision. Records now carry the paired kept/resolved attribution, and the report labels gate failures, emits every measure and reads sweeps against the primary's positions 1-48 with the structural generator gap first. Second runner review: the lock precedes the manifest (none is created beside unknown cities), sweep gaps are paired by seed position against declared baselines (structural variants against structural 0.87, that point against fitted), analysis also binds Python/NumPy/SciPy, and Ctrl-C cancels queued cities while keeping finished ones. Third runner review: interrupts during submission or before a rename keep every finished city (saved means the file exists), and paired sweep gaps use whole-number numerators (exact zero) with Satterthwaite degrees of freedom at rotating points.

**Protocol frozen (2026-11-19).** The research protocol, the ODD and the runner are frozen as of the freeze PR's merge into `main`: H1 as a turnout threshold and its verdict rules, the 200 pinned primary cities, the 48-city sweeps and their baselines, the frontier, and the analysis. `protocol.PROTOCOL_FROZEN` is recorded in every manifest (runner version 3, which also records the confidence level, Δ and the Swiss marker), and `test_the_frozen_protocol_is_unchanged` pins every declared constant and a hash of every primary and sweep city's settings. `delegation/data/` is checked out byte for byte on every platform (`.gitattributes`), so the manifest's beliefs hash is the committed file's. No primary or sweep city was simulated before the freeze. Any later change to frozen material is a dated amendment.

**Benchmark published (2026-11-19).** Both runs were made overnight from the freeze's merge commit `a50ebcc` on a clean checkout (primary 200 cities in 62 min, sweeps 912 cities in 300 min) and are published in `eval/benchmarks/delegation_frontier_v1/`: both reports byte for byte and both manifests (gzipped), CSV summaries (`thresholds`, `levels` with the recomputed simultaneous band, `frontier`, `decomposition`, `measures`), four figures and hash manifests. The city records (about 7 MB) stay local: the benchmark's `.gitignore` excludes them and `metadata.json` keeps their hashes. `python -m eval.delegation_frontier publish` packages the runs, including the city records, and refuses anything but the frozen, clean, complete, self-analysed runs; `verify` checks every committed hash and the runs' provenance, and where the city records are present also rebuilds the summaries byte for byte and re-reads every verdict with the current runner and protocol (about 30 s; the tests that need the records skip without them); `python -m eval.plot_delegation_frontier` draws the figures. Frozen H1 verdict: *overhead condition not met where liquid is ahead*. Liquid's fidelity crosses the representative's between turnout 0.1 and 0.2 (nominal 95% set (0.1, 0.3]), but under 95% of cities keep liquid's overhead at or below 10% at 0.2 (empty-record residents keep their own vote) and at 0.9 (delegation loops). Per level, 0.3 to 0.8 read *supported, gain of at least δ*, +10.2 points at the Swiss marker; topic specialisation is real but never shown worth Δ. All 19 sweep points are ahead at 0.45; only engagement spread 1.0 gives a clean crossing; 12 sweep points have unbounded threshold sets because the frozen band's studentisation rule meets sparse cap-meeting levels at 48 cities. Any change to that band is a dated exploratory amendment. Liquid's handover curve on the overhead-fidelity plane is not in the recorded runs; it is published separately as the exploratory `eval/benchmarks/delegation_handover_v1/` (declared after the freeze, run from `1d92e08` on the 200 primary cities): fidelity rises with every topic handed over up to turnout 0.7 and falls from 0.8, the calibrated point lies on the curve short of its end (depth 8 beats it on both measures at 0.3 to 0.5), and no depth brings mean overhead under the cap at 0.1, 0.2 or 0.9. Its wrong-ballot table (a contrary ballot scored as -1) moves liquid's lead over direct voting about two levels down the dial.

**Walkthrough (2026-11-19 to 11-20, slices A to E of `prompts/demo-5-walkthrough.md`).** `/liquid` is a static long page, "Who Votes for You?", that tells the study's story top to bottom. It is deliberately not styled like the apportionment essay: until every section's content exists it is plain (the site's neutral surfaces through `.story.liquid-story`, no pinned scroll steps, no decorative animation), and its design and animation come after. It holds the frozen verdict word for word, three ways to be represented, the city, the two measures, the mechanism acted out (choosing from the record, routing, chains, loops, lost votes, the calibration) and the overhead-fidelity plane, with one turnout dial shared by every figure and a frozen/design/exploratory/proposal/illustration label on each section. Every quoted number comes from `public/data/liquid-story/`: `scripts/build_liquid_story.py` reads only committed benchmark files and pins inputs and outputs in a manifest; `scripts/build_liquid_example_city.py` recomputes primary city 1 at every level with the frozen code (checked against the recorded city where the local records exist; `--check` rebuilds byte for byte). The dot motif shows one featured question chosen by a fixed rule. `eval/tests/test_liquid_story.py` checks the build, the city's invariants and a byte-for-byte recompute at Swiss turnout. Slice C adds the result (the benchmark's Figure 1), the two edges (with the city coloured by why each resident decides), the ladder and attendance (Figure 2), from `results.json` and the city's `liquid_reason`; slice D adds the sweeps (in the benchmark's own panels), the costs (concentration, poor representation, the cold start and the router's measured errors) and individuals against outcomes (with the city's Ostrogorski-style cases); slice E adds the exploratory handover curve and wrong-ballot table (`exploratory.json`, from `eval/benchmarks/delegation_handover_v1`), the proposals (with the personal agent's bars, 63.2% and 74.7% at Swiss turnout), what is left out, and the methods and sources. The content is complete. A draft outline (2026-11-20, "The story" in that plan) makes `/liquid` a five-part story (the idea, how it works, the result, where it breaks, what we'd build) and moves these sections, as built, to `/liquid/study` as the full study. Slice F built that split: `/liquid/study` holds the sections as built (with GitHub links to the benchmarks), and `/liquid` tells the story in five parts from the same components, each part ending with links to the study's sections. Parts 1 and 2 read at Swiss turnout (`TurnoutProvider`'s `fixed` note replaces their dials) and the dial arrives in part 3; each bottleneck in part 4 names the part 5 proposal that targets it; the app closes part 5. Ben revised the outline the same day: the idea and the basic mechanism first, as if everyone votes; each break followed by its fix; the verdict held back to the turnout section. The everyone-votes reference run (R1, exploratory, `eval/benchmarks/delegation_everyone_votes_v1`) is published: with everyone voting, liquid reaches 81.0% fidelity at 18.3% overhead against the representative's 63.3% at 1%, and all of that overhead is loops. F2 rebuilt `/liquid` to the revised outline (parts 1 and 2 read the everyone-votes data through `useSetting()`). Slice G animated every part on one shared stage (`components/liquid/story/stage.tsx`: votes as orbs, a player that plays once on scroll with replay and a reduced-motion end state), with swipe-through fixes in part 3 and the assembled design in part 5. The fallback study (R2, exploratory, `eval/benchmarks/delegation_fallback_v1`) is published: the representative as default is supported at turnout 0.1 to 0.3 and does nothing for the high end. Slice V (2026-11-23) opened the page with a video Ben records, set in `lib/liquid/explainer-video.ts` and empty until it exists. The old parts 1 and 2 became its readable version (`<details id="read">`, open until the video is set), and the main path became three parts trimmed from 29 figures to 11, with the rest left to the full study. Part 1's dials start at an "everyone votes" stop (`TurnoutProvider`'s `everyoneStop`). Slice H keeps the app simple (Ben, 2026-11-23): a vote nobody casts is not counted, and no remedy goes into the app. H1 (2026-12-01) made part 1's two no-vote breaks problems only, followed by one "Remedies for a missing vote" section (`RemediesFigure` swipes through them on both breaks), and cut part 3's rail to what the app does. H2 (2026-12-02) wrote the city's direct-voting history, judged it, and chose the city's delegates from it (see "History and choice by record"); `GET /scenario` reports the calibration under `history`, and profiles list a resident's past votes. H3 (2026-12-02) added the viewer's authored past record, recommendations in the delegate sheets (`delegation.record.recommend`, `POST /recommendations`), a scorecard on the viewer's profile comparing their delegations, their district's elected representative (`delegation/representatives.py`) and one personal proxy on the closed questions (`POST /scorecard`; only the viewer's vote changes), and three preset scenarios beside Reset demo, each showing one break from part 1 (`delegation/presets.py`). Next: the styling pass.

**Next (vision revised 2026-11-14):** build steps 5 to 8 in the design doc, each its own PR: the population model and four arrangements with history-based delegate choice in `delegation/`; a reproducible frontier benchmark under `eval/benchmarks/delegation_frontier_v1/` (published 2026-11-19); the `/liquid` research walkthrough (planned 2026-11-19 in `prompts/demo-5-walkthrough.md`: five slices, starting with an exploratory handover benchmark); then regenerate the account scenario with history-based delegation and add delegate recommendations and a representation scorecard to the app. Build step 5 is implemented in `delegation/comparison/` (population, delegate choice from vote history, the arrangements, measures); delegates are chosen simultaneously and loops are left to the resolution rule. A full-turnout corner (fidelity 1, overhead 1) is the reference and the winner every arrangement's outcome is compared with; direct voting at real turnout sits below it.

**Done:**
- `delegation/` core (PR #77): voter-written categories, the per-voter routing rule, advisory loop checks, per-question resolution that records unanswered loops, vote copying through `voting/`, and concentration metrics. It reads judgments as plain probabilities and makes no network calls. Tests cover the nine resolution invariants over 300 seeded random networks; `mypy --strict` is clean on the package.
- Jev judgments: `delegation/judgments.py` records the first response per question and category and replays it, failing closed when a judgment is missing; `delegation/nesting.py` does the same for which categories sit inside which; `delegation/jev.py` is the adapter, pinned to `jev-1.14.0` over plain HTTP, and is the one module that uses the network. The key is read from `TYPESAFE_API_KEY` in the environment or `.env.local`.
- Router evaluation: `eval/delegation_router.py` and `python -m eval.run_delegation_router_eval` (`plan`, `smoke`, `collect`, `report`; the paid commands need `--live`), with recorded answers, summary and README in `eval/benchmarks/delegation_router_v1/`. The report rebuilds byte for byte from the recorded answers with no network use.
- Network and API: `delegation/simulate.py` builds the seeded population, its dated delegation changes, homes, turnout and sincere ballots; `delegation/ballots.py` maps each ballot type to its `voting/` method; `delegation/data/scenario_v4.json` holds the city, the category pool, the twelve ballot papers and their measures, the direct-voting history (past questions with their topics at the threshold, and their dated papers), the viewer's account and its past, and the recorded judgments and nesting. `scripts/build_delegation_scenario.py` builds it from the hand-written `measures_v3.json` and `history_v1.json` and the recorded answers: the evaluation's for measures worded as they were judged there, and `delegation/data/recorded_v3/judgments.jsonl.gz` (gzipped) for the eight reworded since and for the city's past questions (`plan`, `collect --live`, `build --strict`). Routes under `/api/delegation`: `GET /scenario`, `GET /people/{person_id}`, `POST /delegations/validate`, `POST /judgments`, `POST /resolve`, `GET /city`, `GET /city/votes/{question_id}`, `POST /trace`, `POST /backtest`. Requests carry only the viewer's delegations and votes; resolution reads recorded judgments only. The server asks Jev about a viewer-written category only when it has the API key and `DELEGATION_LIVE_JUDGMENTS` is switched on, and records the answers under `.cache/delegation/`.
- Category reviews in the Hub use `TYPESAFE_API_KEY` and `DELEGATION_LIVE_JUDGMENTS=1` on the Python server. Set `DELEGATION_LIVE_DAILY_MEASURES=0` for categories alone. The single-process demo reserves one `DELEGATION_LIVE_DAILY_CATEGORIES` slot per uncached review attempt, including comparisons alone and failures, before making any requests. The provider controls the dollar limit separately. The current 21 open questions take up to 21 Jev requests plus a batch for comparisons. Recorded answers survive a partial review, and a retry asks only for what's missing. Viewing saved scores and resolving votes are read-only. Wording is shared across visitors in the server cache. Keep the key out of browser code and committed files.
- Custom category history uses `POST /api/delegation/category-history`. The default reads saved judgments. “Score past questions” sends `allow_live=true` in resumable batches of up to 16 questions. Scope `record` checks the 260 questions from before delegation for recommendations. Scope `replay` checks the 47 later closed questions for the change preview, scorecard and tracer. The app withholds incomplete comparisons. Stored scores never change the original closed results. The single-process server counts each new historical question attempted, including failures, against `DELEGATION_LIVE_DAILY_HISTORY_QUESTIONS` (default 3070 per UTC day). Zero disables new history checks. Live history also requires the category switch, key and a positive category cap.
- The account app (`app/liquid/(app)/`, `components/liquid/`) opens on My Ballot at `/liquid/votes` from section 11 of the essay. `AppShell` provides people search, notifications, account actions and navigation. The account frame fits below the site header. The content, navigation and open dialogs scroll independently in both normal and full-screen modes. My Ballot, profile history, Activity and City Results expand in batches and keep their place on Back. The essay and account share the light `.story.liquid-theme` palette, Newsreader and JetBrains Mono. The account uses a still detail of the cover art.
- `votes.ts` groups each personal receipt by the ballot that would count. The list has All open and Voting for others views, outcome filters, and a History link. An out-of-district voter can receive other votes without having a personal one. The list keeps quick traces and delegation editors in the current question’s context. Open question pages show the ballot wording and voting controls. Tallies and arguments belong to closed questions. Clearing a vote restores normal routing. Abstention prevents representation for that question. `/liquid/hub` manages topics and personal proxies as a list. Incoming delegations and the network are optional views. The editor previews matches before the delegate choice, then previews routes before confirmation. Undo affects the latest delegation edit, preserving direct votes. `/liquid/representation` compares all three arrangements with the same skipped-question replay, including per-question choices, fallback and match results. Old profile scorecard links still work.
- `AccountProvider` resolves open papers against the Python service. Normal choices and activity use local storage. The starter tax delegate is Carmen Underhill, who voted on the first open measure and shares 21 direct tax votes with the viewer. Older saves with the original tax default migrate when there is no record of a tax edit and the activity log is complete. `/liquid/training` groups four introductory exercises and six self-guided scenarios. The former `/liquid/experiments` route redirects to the additional exercises. Completion marks use a separate local storage entry. Practice uses a fresh sample ballot and restores the previous workspace on exit. The active temporary account uses separate tab session storage. Switching or leaving an example preserves the normal account. New Jev requests still save their wording and scores on the service. The detailed method is at `/liquid/about`.

- City results, activity and delegate notices: `GET /api/delegation/city` reports every closed question (ballots that counted with delegation, people who voted themselves, delegated share, largest share, whether the result changed), the same per ballot paper, totals, and the twelve people who decided the most votes for others; a profile lists the dated delegation changes its person made or was party to. `/liquid/city` shows the totals as a stat strip with a trend per ballot paper, the top deciders and a filterable list of closed questions; `/liquid/activity` is the viewer's timeline of delegation changes, categories handed to them and votes cast by or for them, with what they did in this browser on top (kept in local storage with the account). The notifications bell also lists open votes that close within a week, sit with a delegate and have nothing cast.

- The account comparisons follow the current essay. `delegation/advice.py` uses the study’s empirical Bayes priors on the demo city’s pre-delegation ballots. Suggestions require beating the elected representative, on one topic alone or the whole record for proxies. The Hub orders equal estimates by the number of shared ballots and then a fixed draw, with a shared rank across the entire tie. The seeded simulation retains its original draw for equal estimates. The comparison dialog uses the same votes as the ranking, separates direct agreement from district fallback and leaves unknown records unscored. The confirmation step previews actual open votes using the current chains. A simulated move between stand-ins can only switch between candidates tied for the best estimate. The About page counts reciprocal pairs within successful choices and reports decisions without evidence or improvement separately. The scorecard looks only at the viewer’s skipped questions from the closed period for stand-in fidelity, and at all issued questions for incoming votes. The Hub, results, scorecard, tracer and editor share the original voter’s representative fallback. The editor and scorecard replay the same skipped questions. Today’s edits never change closed results. City and profile statistics credit only ballots that counted. The tracer compares alternatives without changing the live rule.
- Routing tracer: `POST /api/delegation/trace` routes one question through today's network with the viewer's delegations and returns the decision model's score for every category in use, the categories votes left under, who holds them, how many found a ballot, the essay’s fallback for unanswered votes, and the same question at each threshold from 0.50 to 0.95. A curated question, open or closed, reads recorded judgments. A drafted yes/no measure uses recorded judgments for its exact wording first and is sent to Jev only when live judgments are on, at most `DELEGATION_LIVE_DAILY_MEASURES` (default 100) new drafts a day; without judgments it fails closed and nobody delegates. `components/liquid/routing-tracer.tsx` opens on demand at `/liquid/trace?question=…` with the vote’s route, category scores, citywide outcomes and hypothetical threshold sweep. Profiles gained a Changes tab listing a person's dated delegation changes, and the library-site approval vote moved to the citywide advisory paper so the viewer can cast it.

- Category grouping: `delegation/grouping.py` derives groups of same-meaning wordings from the recorded containment judgments; the builder plans and collects the judgments for the other wordings and writes `groups` into the scenario, leaving out any wording not fully judged; every category in the API carries `same_as`. In the app (`components/liquid/categories.ts`) a profile's Trusted with panel counts wordings together and lists how each was written, the category field shows what other people write as the viewer types and how many hand it over, the add-a-delegate sheet suggests what people already hand that person, and changing a delegate suggests the people most trusted with the category across its wordings.

- Backtest on edit: `POST /api/delegation/backtest` takes the viewer's delegations as they are and with a change, and routes the viewer's vote on each of the 40 closed questions issued to them through the network of the day its paper closed, once under each set. It also previews open routes with the current preset and skips questions the viewer already voted on. It returns how many votes each set would have handed to a delegate, how often that delegate's recorded choice matched the account's own position, and the questions that would have gone somewhere else. Votes the viewer cast themself are set aside, and it reads recorded judgments only, so a category never judged against the closed questions is named instead of replayed. `components/liquid/backtest-panel.tsx` shows it as "Looking back" in the confirm step of adding, changing and removing a delegation.

- City map: every district in `GET /scenario` carries its part of the unit square, and `GET /api/delegation/city/votes/{question_id}` gives one closed question resident by resident (voted, delegated or not voted, who decided it, and the ballot that counted), the measure's sites, how far a site's pull reaches, and the counted ballots per option in each district. `components/liquid/city-map.tsx` draws it on City Results from the coordinates the simulation already had: the three districts and every home, with the people who decided the most votes for others drawn larger. Picking a closed question colours each home by the ballot that counted for it, marks the sites, draws a line from each delegated vote to whoever decided it, and, for a yes/no measure about one place, compares the yes share near the site with the rest. A table gives the counts by district. The city has no streets and no districting run; only distance to a site matters.

**Next, in order:**
1. Decide the nesting threshold, and switch live judgments on for the deployed API.
2. *(Deferred)* Delegate recommendations driven by demo 2's preference posterior, saved networks, ranked backup delegates.


## Current block explorer integration

`/districts` is the whole districting demo: the nine-chapter Michigan algorithm walkthrough (`prompts/demo-3-explainer.md`) first, then the four-anchor block explorer at `#explorer`. `/districts/explore` redirects there. Apportionment remains a separate demo at `/apportionment` and `/apportionment/explore`. The saved catalog covers 435 / 574 / 692 / 1,000; 574 is a saved benchmark size, not the current apportionment demo's computed 573-seat Wyoming Rule.

`data/districting-block-plans/` contains a small browser manifest, server asset allowlist, generated national outlines and county indexes. `lib/load-block-plans.ts` verifies accepted report/manifest hashes and each requested compressed payload before streaming it. `BLOCK_PLAN_CACHE_ROOT` may point to a preserved `.cache` directory outside this worktree; it is server-only and read-only. All requested paths come from the pinned allowlist and must stay within the applicable root. The default is the current checkout's `.cache`. Large county data is loaded only on demand, never by the national view. Alaska retains its continuous longitude frame; recorded water/exclave links stay separate from physical connectivity.

The original block numerical pipeline and immutable benchmark evidence remain in the preserved source checkout until separately ported/reviewed. Integrating saved plans does not rerun those algorithms. State border display geometry is derived from dissolved full outlines, then simplified for context; it does not change or revalidate district assignments.

State comparison layers are separate, display-only assets: 2020 tract population density (block populations divided by block land area, aggregated by tract), 2020 counties, and Census 119th Congressional District boundaries (2025 vintage). The shared state explorer loads county geometry for navigation and shows counties by default; other reference layers load when enabled. All layers share the computed plan's projection, including Alaska's continuous longitude frame. Keep computed outlines and enabled recorded connections above reference layers. Reference coastlines are cartographically generalized and must never become inputs to connectivity validation; density is a tract average, not the location of individual residents. Record source URLs, vintages and hashes when rebuilding comparison assets. The 119th Congress reference remains a 435-seat map at every computed House-size anchor.

All 50 states have land-focused display derivatives at all four anchors: hide original `ALAND20=0` block polygons, retain mixed land/water blocks, and preserve every saved assignment and population. These are the default national/state displays, with a full census extent toggle returning the original assets. This is land-focused, not an exact shoreline mask. Cyan derived water connections explain verified same-district paths through hidden source blocks; they are distinct from recorded policy links and never become solver inputs. Paths are checked at Polygon-part level, including multipart land endpoints and access to unchanged recorded endpoints, and must explain every display component. Do not infer these connections from generalized reference coastlines or nearest-island proximity. Density and on-demand block canvases clip to the derivative in land mode. Alaska keeps continuous longitudes. Michigan's original derivatives remain unchanged; `build_state_land_display.py` prepares additive fragments for other states and `publish_state_land_display.py` validates and publishes the complete set with byte-exact manifest/index backups. Never rerun solvers or regenerate blocks to change display geometry.

Michigan's state explorer uses a dedicated cleaned overview at all four anchors, superseding the earlier reuse of the coarse (`national`) derivative. A common state mask suppresses small enclosed water holes for overview display, allocating the restored display area by saved district ownership. Open channels, larger holes and holes containing land islands remain. District dividers are separate from the subdued coast layer, so shoreline detail does not acquire a bright district stroke. Inspection controls geometry: Districts and Counties use the simplified overview without loading fine polygons or blocks; Blocks loads fine boundaries and spatial block chunks. There is no independent overview/detail mode or Exit detail view. Districts/Counties permit 1–256× zoom; entering Blocks raises zoom to at least 7× and bounds it to 6–256×. Selection fits the chosen geography and updates its card without changing inspection or creating a selection-specific zoom floor. Leaving Blocks aborts requests and releases fine geometry/cache. Full census extent uses generalized national geometry outside Blocks; exact outlines require Blocks and full extent. Fill, clipping and hit testing use the selected coverage. Static district/connection paths and county centroids are memoized across movement. Generalization must not claim to restore ideal straight power-diagram edges or erase genuine connectivity-repair bends.

The national land view uses cleaned overviews with matching shared-divider and coast meshes for every state. District fills have no per-ring strokes; thin white state boundaries follow only top-level coast rings. Every enclosed shoreline stays subdued, including islands inside inland lakes: even-depth land rings are not automatically outer state borders. Coast classification runs offline using ring containment, independent of winding, without changing coordinates. Five bundled layers per anchor carry fills, classified coast, dividers, derived paths and original recorded links; layer plan identities, populations and coordinate frames must match before rendering. Full census extent restores the original national geometry. Alaska/Hawaii keep their separate inset projections. No county/block data is requested nationally.

Optional `nationalLandAnchors` provide lighter national-only fills and matched coast/divider meshes. `build_national_land_overview.py` derives them from existing land displays using jointly simplified shared boundary arcs, preserving original coordinate subsequences, district properties, polygon parts/holes and coordinate frames. Exterior source edges near neighboring states remain exact; rejected candidates explicitly retain original geometry. This does not repair pre-existing interstate display seams or revalidate saved-plan physical connectivity. Recorded and derived connection asset references are reused exactly. `--publish-prepared` validates complete four-anchor coverage, pinned base/runtime/assets and original topology, then adds the national descriptors with byte-exact metadata backups. Original state geometry, census extent, plans/proofs and block chunks remain unchanged.

National drawing preparation lives in `lib/block-national-render.ts`. Cache only successful complete SVG preparations, keyed by anchor, coverage mode, content-addressed assets, plan identities, coordinate frames and drawing dimensions. The shared LRU holds at most two views and an estimated 64 MiB of path strings/bookkeeping; decoded asset caches remain separate, so this is not a browser heap limit. Partial border-error maps must not enter that cache. Memoized district fills, meshes and connection layers stay stable during hover; only affected state controls and borders update. Keep opacity inherited per path, keyboard focus separate from pointer hover, and selection callbacks current. Anchor remounts still reset UI preferences while permitting reuse of the prepared drawing.

The Michigan explorer defaults to Districts inspection, independent of the selected data card. All three inspection choices remain available. Counties remain selectable after a county click, including neighboring counties outside the selected district. Only explicit Blocks inspection loads the spatial index and block geometry, using small spatial chunks whose full source bounds intersect the viewport. Chunks contain unique, whole, unchanged saved blocks, including spanning polygons and water blocks; the storage grid never clips geography or becomes a district boundary. County shares use the whole county's residents from the saved summary, not area or loaded block counts; zero-population blocks remain in the totals. Selecting a block updates its actual county and district context. Already available blocks remain inspectable while new coverage is loading.

Michigan's session cache shares overlapping in-flight requests and uses two concurrent loads. It distinguishes complete viewport coverage from trusted cached coverage that can remain visible during loading; a newly requested group appears together when complete. Cached subset zooms resolve without refetch or repeated geometry preparation. Prepared bounds/indexes and lazy paths keep stable identity; inactive chunks use a 64 MiB raw-JSON LRU budget, with active coverage retained even if it exceeds that soft total budget. Raw bytes are not a heap-memory bound. Anchor changes and leaving Blocks cancel and release the session. The canvas can transform the intersecting footprint of a valid previous frame during pan/zoom, while newly exposed regions show the base map and a loading indicator. Appearance or dimension changes must invalidate unsafe raster reuse; pending/error coverage must never be labeled complete. Counties and city points start on; density, congressional boundaries and derived/recorded connections start off. The desktop map scales to the viewport height while preserving its aspect ratio. At desktop widths of at least 1280px, the explorer uses a left plan-selection/geography sidebar, central map, and right display-settings sidebar. House sizes, state/district selection and county/block searches stay beside the map; opacity sliders appear for enabled reference layers and longer explanations stay under Sources and interpretation. Sidebars have bounded independent overflow. Smaller screens stack the same controls and keep display settings collapsible below the map. The responsive layout uses a single controls instance and preserves the map aspect ratio. Anchor changes reset Michigan's selection, cache and controls. City points cover 91 incorporated Michigan cities with at least 10,000 residents in the 2020 Census, using pinned official Gazetteer coordinates and Census population counts; points do not assign an entire city to a district.

`scripts/build_michigan_explorer.py` combines independently verified geometry and saved-block summaries into 21 immutable assets (four geometry layers plus one summary per plan, and one city collection). `scripts/build_michigan_spatial_blocks.py` follows it in `npm run prepare:block-plans`, adding the small-area block assets and optional `spatialIndex` references. A 0.125° storage grid is adaptively split to at most 256 blocks / 512 KiB raw per ordinary chunk; individual large blocks remain whole and can exceed that limit. Full-feature fingerprints, unique GEOIDs, county/district populations and before/after preservation hashes are reconciled for every anchor. Spatial publication only adds references/assets; earlier reports and accepted records remain intact. The spatial report is `data/districting-block-plans/michigan-spatial-blocks-report.json`; `scripts/audit_michigan_spatial_chunks.py` independently checks served payloads against saved county exports. No solver runs or saved-plan edits are involved. See `prompts/block-plan-main-integration.md` for historical and current validation. Geometry benchmarks use pinned real assets; their Node CPU and memory measurements must not be described as browser FPS, input latency or browser memory.

### Shared state explorer rollout

The all-state implementation is `StateBlockExplorer` with generic interaction, spatial cache and assignment-loading helpers. Michigan names remain compatibility exports for its existing tests. `manifest.stateExplorers` enables the shared component per state; older bundles retain the previous state-map fallback. Districts/Counties/Blocks inspection, retained block coverage during new loads, county switching and whole-county resident shares follow the Michigan behavior described above. The shared national/state dashboard places House-size and geography controls on the left and display controls on the right at desktop widths; one responsive instance of each control stacks on smaller screens. Preserve map aspect ratios and existing anchor remount keys when changing this layout. Counties and city/place points start on. Recorded policy links also start on when present, with separate water/exclave styling and endpoint inspection. Density, current congressional boundaries and derived water paths start off.

Blocks inspection also preflights the complete visible chunk set against an active-view target of 32 MiB raw JSON and 20,000 blocks. Dense views zoom closer before requesting geometry; every intersecting chunk is still included, rather than truncating counties or block lists. Apply this to entry, fits, county switches, pan and zoom, including the render when the async spatial index first arrives. Keep prior affordable coverage during camera correction and loading. An indivisible outlier that still exceeds the target at maximum zoom must show an explicit unavailable-area message and must not start the oversized load. This camera/request budget is separate from the cache's inactive-data budget and is not a browser heap guarantee. Saved polygons, assignments and Alaska coordinates are unchanged.

Michigan's validated land-focused assets remain unchanged. Generic state land geometry uses jointly simplified overview/fine polygons and separate coast/divider meshes. Each original census overview is retained as `censusOverview`; the coverage toggle must use it rather than the new land overview. Alaska's state geometry, spatial indexes and city points use the continuous longitude frame, including values below −180. Never substitute the wrapped national Alaska asset in this explorer. Exact geometry requires Blocks inspection and full census extent wherever a land derivative is available.

Outside Michigan, city/place points include incorporated places and census-designated places with at least 10,000 residents in the 2020 Census. Michigan retains its 91-city selection. Labels, coverage, Census source URLs and hashes live in `cityMetadata`; a point never assigns the entire place population to its district. County names remain neutral where the source does not identify borough/parish/independent-city labels.

`build_state_explorer_cities.py`, `build_state_explorer_geometry.py` and `build_state_explorer_blocks.py` produce independent fragments without changing the live manifest. Schema-2 spatial chunks share unchanged geometry between anchors; a small per-plan sidecar restores district IDs in the exact source-feature order. Validate plan/state/frame/chunk identity, geometry digest, assignment count/range and reconciled population before preparing or drawing blocks. Michigan schema-1 assets remain valid. Cache budgets count both geometry and assignment bytes. The single-worker block pass is resumable by completed state and freezes its four runtime sources while active; do not duplicate or edit an active run.

`publish_state_explorer.py --publish` is the final preparation step. It requires all 50 states, 181 accepted plan identities and exactly 200 anchor/state memberships, validates compressed/raw asset hashes, population summaries, sidecars, source/runtime preservation and original proofs, and saves exact manifest/index backups before adding `stateExplorers`. It never edits accepted plans or runs a solver. A successful publication report plus production build and browser checks are required before calling the rollout complete. While generation is pending, the existing preview remains authoritative.

The generated directory has roughly half a million assets. It is excluded from Tailwind class discovery and automatic NFT traversal, while final API tracing explicitly includes every generated gzip asset via 16 hash-prefix globs plus the metadata/catalog files. The guarded early-tracer hook is specific to Next 15.2.8 and must be reviewed/tested on upgrades; do not silently disable its guard or blanket-exclude generated assets from final route traces. Historical cache-backed assets and proofs retain the read-only `BLOCK_PLAN_CACHE_ROOT` mount contract. Final trace coverage and live asset-serving checks are separate from successful source compilation.

Deployments do not ship that directory. Git tracks only the manifest, build reports and final catalog; `npm run publish:block-plans` verifies every proof and payload against the index and uploads missing assets to Cloudflare R2 under their route keys. Setting `BLOCK_PLAN_ASSET_ORIGIN` at build time adds a `beforeFiles` rewrite from `/api/district-plans/*` to the bucket, and `loadBlockPlanManifest` falls back to the tracked manifest (still pinned to the catalog hash) when no server index exists. Leave the variable unset locally to keep the verified disk route.
