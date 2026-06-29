# Promptly Engine v2 — Canonical Documentation

> **Scope of this document**
>
> This document describes **everything built so far** in Promptly Engine v2. It
> is written so that:
>
> - the engine can be reused independently of Promptly
> - future work can be appended **without rewriting earlier sections**
> - a new engineer can understand _why_ each file exists, not just _what_ it
>   does
>
> **Chronological order matters**. This document follows the order in which the
> engine was designed and built.

---

## Table of Contents

1. [High-level engine philosophy](#0-high-level-engine-philosophy-read-once)
2. [Architecture Overview](#architecture-overview)
3. [Infrastructure (`utils/`)](#1-utils--engine-infrastructure)
   - [Configuration](#11-utilsconfigpy)
   - [Engine Config (Dynamic)](#12-utilsengine_configpy)
   - [Logger](#13-utilsloggerpy)
4. [Data Contracts (`models/`)](#2-models--engine-data-contracts)
5. [Pipeline Stage 1: Intent Analysis](#3-stage-1-intent-analysis)
6. [Pipeline Stage 2: Clarification](#4-stage-2-clarification)
7. [Pipeline Stage 3: Context Building](#5-stage-3-context-building)
8. [Pipeline Stage 4: Prompt Authorship](#6-stage-4-prompt-authorship)
9. [Observability & Metrics](#7-day-5-metrics--observability-engine-instrumentation)
   - [Token Usage Tracking](#token-usage-tracking--session-aggregation)
10. [Extension Points](#extension-points-future-sections)

---

## 0. High-level engine philosophy (read once)

Promptly Engine is a **pure prompt-engineering engine**.

It is intentionally:

- stateless
- provider-agnostic (via LangChain)
- UI-agnostic
- backend-agnostic

The engine **does not**:

- handle auth
- store data
- manage users
- manage billing

It **only**:

- analyzes user intent
- generates clarification questions
- structures context for prompt optimization (Day 3+)

---

## Architecture Overview

### Data Flow

```mermaid
graph TD
    UserInput[User Input] --> IntentAnalysis(Intent Analysis)
    IntentAnalysis --> IntentResult[IntentResult]
    IntentResult --> QuestGen(Questionnaire Generator)
    QuestGen --> Questions[Questions]
    
    UserAnswers[User Answers] --> ContextBuilder(Context Builder)
    Questions --> ContextBuilder
    IntentResult --> ContextBuilder
    
    ContextBuilder --> PromptContext[PromptContext]
    PromptContext --> Optimizer(Prompt Optimizer)
    Optimizer --> OptimizedPrompt[Optimized Prompt]
```

### Pipeline Summary

1. User provides raw prompt
2. `IntentAnalyzer` → `IntentAnalysisResult`
3. `QuestionnaireGenerator`:
   - routes by domain
   - dynamically generates questions
   - applies max-question cap
4. Engine returns:
   - intent analysis
   - zero or more clarification questions
5. `ContextBuilder`:
   - Normalizes answers into `PromptContext`
6. `PromptOptimizer`:
   - Authors master prompt from context

---

## 1. `utils/` — Engine infrastructure

### 1.1 `utils/config.py`

**Purpose**

- Centralized, non-secret configuration for the engine
- Single source of truth for tunables

**Why it exists**

- Prevents magic numbers spread across files
- Allows backend / product to override config cleanly
- Keeps engine deterministic

**Contents**

- `EngineConfig` (Pydantic model)
  - `llm_model`: which LLM the engine uses (e.g. `gpt-5-mini`, `gpt-4o-mini`)
  - `llm_temperature`: sampling temperature
  - `max_questions`: hard cap on generated clarification questions

**Important design rule**

- Secrets (API keys) do **not** live here
- Secrets are loaded via `.env` by the caller

---

### 1.2 `utils/engine_config.py`

**Purpose**

- Dynamic, request-scoped configuration
- Allows overriding models for specific pipeline stages

**Why it exists**

- Allows using a cheaper model for questionnaires (`gpt-4o-mini`) and a smarter
  model for optimization (`gpt-4o`).
- Passed down through pipeline components.

**Contents**

- `EngineConfig` (Dataclass)
  - `questionnaire_model`: Optional override.
  - `optimizer_model`: Optional override.

**Helper**

- `resolve_engine_config(config)`: Merges provided config with defaults.

---

### 1.3 `utils/logger.py`

**Purpose**

- Engine-wide logging with structured context support

**Why it exists**

- Logging must be consistent across layers
- Enables debugging, observability, and later production monitoring

**Key design decisions**

- Uses Python `logging`
- Supports structured context via `extra={"context": {...}}`
- Human-readable output, not JSON-only

**Key components**

- `ContextFormatter`
  - Extends `logging.Formatter`
  - Appends structured `context` as JSON when present
- `get_logger(name)`
  - Returns a configured logger
  - Ensures no duplicate handlers

**Standard logging contract (important)**

- Use `logger.info("message", extra={"context": {...}})`
- Context must be:
  - bounded
  - non-sensitive
  - serializable

---

## 2. `models/` — Engine data contracts

### 2.1 `models/engine_types.py`

**Purpose**

- Shared enums and core result models

**Key elements**

- `PromptDomain`
  - `generic`
  - `image`
  - `video`
- `IntentAnalysisResult`
  - `domain`
  - `confidence`
  - `intent_summary`

**Why it exists**

- Intent analysis must produce a stable, typed output
- Downstream stages (Day 2, Day 3) depend on this contract

---

### 2.2 `models/question_models.py`

**Purpose**

- Defines the **user-facing question schema**

**Key elements**

- `QuestionType`
  - `multi_choice`
  - `text`
- `Question`
  - `id`: stable identifier
  - `text`: question text
  - `type`: question input type
  - `options`: MCQ suggestions (if applicable)
  - `required`: whether the question must be answered

**Important invariant**

- All multi-choice questions implicitly allow an **"Other" free-text input**
- This is a product-level guarantee, not an LLM suggestion

---

### 2.3 `models/questionnaire_models.py`

**Purpose**

- Wrapper model required for structured parsing of questionnaires

**Why it exists**

- LangChain parsers require a single Pydantic root object

**Key element**

- `QuestionnaireResponse`
  - `questions: List[Question]`

---

## 3. Stage 1: Intent Analysis

### 3.1 `prompts/intent_analysis.py`

**Purpose**

- Analyze a raw user prompt
- Determine intent domain and summarize intent

**Output contract**

- Must produce JSON matching `IntentAnalysisResult`

**Used by**

- `IntentAnalysisChain`

---

### 3.2 `chains/intent_analysis_chain.py`

**Purpose**

- Owns the LangChain pipeline for intent analysis

**Responsibilities**

- Model selection
- Prompt wiring
- Structured output parsing

**Logging**

- Logs initialization parameters
- Logs execution start and completion

---

### 3.3 `analyzer/intent_analyzer.py`

**Purpose**

- Public API for Day 1: intent analysis

**Why it exists**

- Decouples engine consumers from LangChain internals

**Responsibilities**

- Call `IntentAnalysisChain`
- Return `IntentAnalysisResult`

**Logging**

- Start of analysis
- Completion with domain + confidence

---

## 4. Stage 2: Clarification

> Prompts are treated as **first-class assets**. They encode reasoning
> strategies, not just instructions.

### 4.1 Prompts (Domain Specific)

#### `prompts/questionnaire_generic.py`

**Purpose**

- Dynamically generate clarification questions for **generic text prompts**

**Core idea**

- Enumerates 9 prompt-optimization dimensions (task, audience, role, rigor,
  etc.)
- Teaches the LLM _how to think_ about missing context

**Key rules encoded**

- Zero questions is valid
- Prefer MCQs
- Avoid redundancy
- Ask only high-impact questions

#### `prompts/questionnaire_image.py`

**Purpose**

- Generate clarification questions for **image generation prompts**

**Core idea**

- Enumerates 8 visual dimensions (subject, composition, style, camera, lighting,
  etc.)
- Compensates for weaker models by enforcing visual reasoning

**Special handling**

- Explicit caution around mixing real people with cartoon characters

#### `prompts/questionnaire_video.py`

**Purpose**

- Generate clarification questions for **video generation prompts**

**Core idea**

- Emphasizes temporal reasoning (motion, camera movement, pacing)
- Prevents static or slideshow-like outputs

**Key video dimensions**

- action & motion
- temporal structure
- camera behavior
- duration & pacing

---

### 4.2 `chains/questionnaire_chain.py`

**Purpose**

- LangChain pipeline for **dynamic questionnaire generation**

**Responsibilities**

- Route prompt based on `PromptDomain`
- Invoke appropriate questionnaire prompt
- Parse structured questionnaire output

**Key behaviors**

- Domain → prompt routing
- No hardcoded question content

**Logging**

- Initialization (model + temperature)
- Prompt selection
- Question count produced

---

### 4.3 `analyzer/questionnaire_generator.py`

**Purpose**

- Public API for Day 2: questionnaire generation

**Responsibilities**

- Orchestrate questionnaire chain
- Enforce hard question cap
- Return final list of questions

**Important rule**

- Cap is applied **after generation** (shape constraint, not content constraint)

**Logging**

- Start of generation
- Cap application (if triggered)
- Completion with final question count

---

## 5. Stage 3: Context Building

### Purpose

Day 3 introduces a **deterministic Context Builder** that converts questionnaire
answers into a structured, reusable context object.

This stage is the final **non-LLM** stage in the pipeline.

---

### Design principles

- **Mechanical interpretation only**
  - No summarization
  - No semantic inference
  - No rewriting
- **Lossless & reversible**
- **Deterministic** (same input → same output)
- **Version-aware** without user-facing history

---

### New models introduced

#### `models/answer_models.py`

Defines the raw, normalized representation of a user’s answer.

- `QuestionAnswer`
  - `question_id`
  - `selected_options` (MCQ selections)
  - `other_text` (free-form input)

This model preserves exactly what the user provided.

#### `models/context_models.py`

Defines the structured context passed to future optimizers.

- `PromptContext`
  - `context_version`
  - `engine_version`
  - `original_prompt`
  - `domain`
  - `intent_summary`
  - `answers` (list of `QuestionAnswer`)

This object is serializable, inspectable, and reusable.

---

### New analyzer introduced

#### `analyzer/context_builder.py`

**Purpose**

- Public API for Day 3
- Builds `PromptContext` from user answers

**Responsibilities**

- Accept raw answers
- Normalize into structured context
- Attach version metadata

**Important guarantees**

- No LLM calls
- No prompt modification
- No interpretation beyond structural normalization

---

### Why Day 3 exists

Without Day 3:

- prompt optimization is opaque
- versioning is impossible
- explanations are unreliable

With Day 3:

- every optimization is traceable
- answers are preserved faithfully
- future re-optimization is trivial

---

## 6. Stage 4: Prompt Authorship

### Overview

Day 4 is the **final authoring stage** of the Promptly v2 engine. Its
responsibility is to convert the **structured prompt context** (produced in
Day 3) into a **fully executable master prompt** that can be passed directly to
any downstream LLM or multimodal model.

This stage does **not** refine, edit, or polish the user’s original prompt.
Instead, it **authors a brand-new prompt from scratch**, using structured
context as raw input material.

This design is intentional and is the primary reason Promptly v2 is able to
match or exceed Promptly v1 output quality, even on smaller models such as
`gpt-4o-mini`.

---

### Position in the Pipeline

Day 4 executes **after**:

- **Day 1** – Intent Analysis
- **Day 2** – Clarification Question Generation
- **Day 3** – Context Builder

By the time Day 4 runs:

- The user’s intent is already classified
- Any missing information has been requested and answered
- All information has been normalized into a structured `PromptContext`

Day 4 is the **only stage** that produces user-visible prompt output.

---

### Core Responsibility

#### What Day 4 DOES

- Authors a **complete master prompt**
- Decides and enforces:
  - Professional role
  - Task framing
  - Contextual grounding
  - Procedural steps
  - Constraints and requirements
  - Output format
  - Quality assurance instructions
- Injects **helpful background context** even if the user did not explicitly
  provide it
- Produces prompts that are:
  - Deterministic in structure
  - Explicit in expectations
  - Optimized for execution by smaller models

#### What Day 4 DOES NOT Do

- Does **not** analyze intent (Day 1)
- Does **not** ask clarification questions (Day 2)
- Does **not** interpret or validate answers (Day 3)
- Does **not** store, version, or persist prompts
- Does **not** evaluate output quality

This strict boundary prevents architectural leakage and keeps the engine
modular.

---

### Design Principle: Prompt Authorship (Not Refinement)

Promptly v2 explicitly models **prompt authorship** as a first-class
responsibility.

#### Refinement (what Day 4 is NOT)

- Tweaking wording
- Expanding sentences
- Preserving original phrasing
- Making small stylistic improvements

Refinement assumes the original prompt is already well-structured. This
assumption fails on smaller models.

#### Authorship (what Day 4 IS)

- Treats the original user prompt as **intent only**
- Treats structured context as **notes**
- Writes a new, authoritative instruction that:
  - Assigns a role
  - Specifies a task
  - Provides background
  - Enforces structure
  - Forces procedural execution

This mirrors Promptly v1 behavior while preserving v2’s clean architecture.

---

### Canonical Output Structures (Non-Negotiable)

The optimizer **must always output all required sections** for a given domain.
Partial or descriptive outputs are invalid.

Markdown formatting is used intentionally to make prompts immediately
executable.

---

### Generic / Text Prompt Structure

Every generic/text prompt authored by Day 4 MUST contain the following sections
**in order**:

#### 1. Role & Task Declaration

A single opening paragraph that explicitly defines:

- The professional role the model must assume
- The task to be performed
- The intended audience

Example (structure, not content):

> You are a <ROLE>. Your task is to <TASK>. The target audience is <AUDIENCE>.

This framing strongly influences tone, rigor, and vocabulary.

#### 2. Context

A bold-headed **Context** section that includes:

- Background information derived from intent
- Helpful domain assumptions
- Framing that makes the task easier to execute

Context **may include injected knowledge** (e.g. industry trends, common
scenarios). This is intentional and not considered hallucination.

#### 3. Task (Procedural Steps)

A bold-headed **Task** section containing:

- Numbered steps
- Ordered execution
- Coverage guarantees

Procedural steps force:

- Logical flow
- Adequate depth
- Length control

#### 4. Requirements

A bold-headed **Requirements** section listing:

- Constraints (tone, length, style)
- Inclusion/exclusion rules
- Structural expectations

These are treated as hard constraints.

#### 5. Output Format

A bold-headed **Output Format** section specifying:

- Exact structure of the final output
- Headings, sections, or layout expectations

This functions as an output schema.

#### 6. Quality Assurance

A bold-headed **Quality Assurance** section that instructs the model to:

- Review its own output
- Verify constraints are met
- Ensure clarity, completeness, and correctness

This significantly improves reliability on smaller models.

---

### Image Prompt Structure

Image prompts authored by Day 4 MUST include all sections below.

#### Required Sections

1. **Subject**
   - Identity, pose, interaction, visual emphasis

2. **Style / Medium**
   - Photorealistic, illustration, 3D render, hybrid, etc.

3. **Composition**
   - Framing, perspective, subject placement, aspect ratio

4. **Lighting**
   - Direction, intensity, time of day, light quality

5. **Color Palette**
   - Dominant colors, contrast style

6. **Mood / Atmosphere**
   - Emotional tone conveyed visually

7. **Background / Environment**
   - Scene, location, environmental details

8. **Camera / Lens**
   - Lens type, focal length, depth of field, camera angle

9. **Quality Assurance**
   - Instruction to ensure visual coherence and clarity

All ambiguity must be resolved decisively.

---

### Video Prompt Structure

Video prompts authored by Day 4 MUST include all sections below.

#### Required Sections

1. **Scene & Subject**
   - Who or what appears, and where

2. **Action & Motion**
   - What happens over time

3. **Temporal Structure**
   - Beginning, progression, ending, or looping

4. **Camera Movement**
   - Static, pan, tracking, cinematic movement

5. **Style & Realism**
   - Cinematic, animated, documentary, hybrid

6. **Lighting & Mood**
   - Visual tone and emotional feel

7. **Duration & Pacing**
   - Approximate length and rhythm

8. **Audio**
   - Music, dialogue, ambient sound, or silence

9. **Quality Assurance**
   - Instruction to ensure temporal and cinematic coherence

Video prompts prioritize **motion and time**, not static description.

---

### Code-Level Components

#### `analyzer/prompt_optimizer.py`

**Responsibility** Engine-facing API for prompt optimization.

**Primary Method**

```python
optimize(context: PromptContext) -> str
```

**Behavior**

- Accepts structured `PromptContext`
- Delegates execution to `PromptOptimizerChain`
- Returns the authored master prompt as a string

This file contains **no LangChain logic** and no domain-specific prompting.

#### `chains/prompt_optimizer_chain.py`

**Responsibility** Owns LangChain composition for prompt authorship.

**Key Responsibilities**

- Instantiates the LLM using `ENGINE_CONFIG`
- Selects the correct optimizer prompt based on domain
- Executes the prompt authoring chain

**Primary Method**

```python
run(context: PromptContext) -> str
```

This is the **only location** where:

- LLMs are instantiated
- Optimizer prompts are wired

#### Optimizer Prompt Templates

#### Files

- `prompts/optimizer_generic.py`
- `prompts/optimizer_image.py`
- `prompts/optimizer_video.py`

Each file:

- Enforces full prompt authorship
- Defines a domain-specific master prompt
- Uses markdown bold headers
- Explicitly forbids partial or descriptive outputs

These templates are the **behavioral contract** of Day 4.

---

### Logging & Observability

Day 4 emits structured logs for:

- Optimizer initialization
- Optimization start
- Optimization completion

Logged metadata includes:

- Domain
- Context version
- Optimizer version
- Output length

This enables:

- Debugging prompt quality
- Comparing model behavior
- Detecting regressions

---

### Rationale

Smaller language models struggle with:

- Inferring roles
- Inventing structure
- Self-imposing procedural discipline

Day 4 eliminates these weaknesses by **externalizing structure** and enforcing
authorship.

This makes prompt quality:

- Deterministic
- Model-agnostic
- Stable across domains

---

## 7. Day 5: Metrics & Observability (Engine Instrumentation)

### Purpose of Day 5

Day 5 introduces **observational metrics** into the Promptly v2 engine.

The goal is **not** to evaluate output quality or “improvement” heuristics, but
to:

- Make engine behavior transparent
- Measure where time is actually spent
- Expose meaningful, honest metrics to the frontend
- Enable future performance tuning and debugging
- Avoid misleading or fabricated “improvement scores”

Day 5 metrics are **descriptive, not judgmental**.

---

### Design Principles

Day 5 metrics follow these strict principles:

1. **Observational only**
   - No LLM-based evaluation
   - No scoring of “prompt quality”
   - No semantic guessing

2. **Deterministic**
   - Same input → same metrics
   - No randomness
   - No heuristics based on model output quality

3. **Stage-owned timing**
   - Each pipeline stage owns its own timer
   - No nested timers
   - No inferred deltas

4. **Composable**
   - End-to-end time is computed as a sum
   - Not measured directly

5. **Frontend-safe**
   - Metrics are understandable by users
   - No misleading numbers
   - No vanity metrics

---

### Pipeline Stages Covered

Day 5 instruments the full Promptly v2 engine pipeline:

| Stage                    | Day   | Responsibility                    |
| ------------------------ | ----- | --------------------------------- |
| Intent Analysis          | Day 1 | Understand prompt domain & intent |
| Questionnaire Generation | Day 2 | Generate clarification questions  |
| Context Building         | Day 3 | Build structured prompt context   |
| Prompt Optimization      | Day 4 | Generate optimized prompt         |
| Metrics Aggregation      | Day 5 | Collect & expose metrics          |

---

### Metrics Architecture Overview

#### Key Components

Day 5 introduces two core components:

1. **`MetricsCollector`**
2. **`EngineMetrics` (and sub-models)**

These are strictly separated:

- `MetricsCollector` → **measurement**
- `EngineMetrics` → **representation**

---

### `MetricsCollector`

#### Purpose

`MetricsCollector` is a lightweight utility that measures **wall-clock execution
time** for a single, isolated operation.

#### Characteristics

- Uses a context manager (`with timer.track():`)
- Measures elapsed time in milliseconds
- Does not know _what_ it is measuring
- Does not aggregate or infer anything

#### Usage Pattern

Each pipeline stage uses exactly **one** `MetricsCollector`.

Example (conceptual):

```python
timer = MetricsCollector()

with timer.track():
    do_work()

elapsed_ms = timer.processing_time_ms
```

---

### Per-Day Timing Model

#### Why Per-Day Timing?

Earlier approaches attempted to measure:

- “end-to-end time”
- “optimization time”

directly using nested timers.

This was rejected because:

- Nested timers produce ambiguous results
- Optimization time often equals end-to-end time
- Numbers become misleading

#### Final Model (Approved)

Each pipeline stage measures **only itself**.

End-to-end time is **derived**, not measured.

---

### `ProcessingTimeMetrics`

#### Purpose

Represents **all engine processing time**, broken down by pipeline stage.

#### Definition

```python
class ProcessingTimeMetrics(BaseModel):
    """
    Captures engine processing time across pipeline stages.

    All values are in milliseconds.

    - day1_intent_ms: Time spent on intent analysis (Day 1)
    - day2_questionnaire_ms: Time spent generating clarification questions (Day 2)
    - day3_context_ms: Time spent building structured context (Day 3)
    - day4_optimization_ms: Pure optimization compute time
      (context -> optimized prompt) (Day 4)
    - end_to_end_ms: Total engine processing time
      (sum of Day 1–4 timings)
    """

    day1_intent_ms: int
    day2_questionnaire_ms: int
    day3_context_ms: int
    day4_optimization_ms: int
    end_to_end_ms: int
```

#### Important Notes

- `day4_optimization_ms` is the **only** time that reflects LLM prompt
  optimization
- `end_to_end_ms` is computed as:

```text
day1 + day2 + day3 + day4
```

- No field overlaps another
- No field is inferred indirectly

---

### Structural Completeness Metrics

#### Purpose

To describe whether the optimized prompt contains the **expected structural
sections** for its domain.

This metric:

- Does **not** evaluate quality
- Does **not** judge correctness
- Only checks presence of expected sections

#### Definition

```python
class StructuralCompletenessMetrics(BaseModel):
    present_sections: int
    expected_sections: int
```

#### How It Works

Each domain defines a fixed list of required sections:

- **Generic prompts**
  - Context
  - Task
  - Requirements
  - Output Format
  - Quality Assurance

- **Image prompts**
  - SUBJECT
  - STYLE / MEDIUM
  - COMPOSITION
  - LIGHTING
  - COLOR PALETTE
  - MOOD / ATMOSPHERE
  - BACKGROUND / ENVIRONMENT
  - CAMERA / LENS

- **Video prompts**
  - SCENE & SUBJECT
  - ACTIONS & MOTION
  - CAMERA MOVEMENT
  - SHOT SEQUENCE
  - STYLE & REALISM
  - LIGHTING & MOOD
  - DURATION & PACING
  - AUDIO

The engine checks for section headers using deterministic string matching.

---

### Clarification Metrics

#### Purpose

To describe how much user clarification was used in optimization.

#### Definition

```python
class ClarificationMetrics(BaseModel):
    questions_generated: int
    answers_used: int
```

#### Interpretation

- If `answers_used == questions_generated`
  - All generated clarifications were used
- If `questions_generated == 0`
  - Prompt was optimized without clarification

No value judgment is attached to either case.

---

### `EngineMetrics`

#### Purpose

Top-level container for all Day 5 metrics.

#### Definition

```python
class EngineMetrics(BaseModel):
    processing_time: ProcessingTimeMetrics
    structural_completeness: StructuralCompletenessMetrics
    clarifications: ClarificationMetrics
    transformation_type: str
```

#### `transformation_type`

A descriptive string indicating the type of transformation performed, e.g.:

- `generic_prompt_authored`
- `image_prompt_authored`
- `video_prompt_authored`

This is useful for:

- analytics
- filtering
- future experimentation

---

### Where Metrics Are Collected

#### Stage Ownership

| Stage | File                     | Metric Collected         |
| ----- | ------------------------ | ------------------------ |
| Day 1 | `IntentAnalyzer`         | `day1_intent_ms`         |
| Day 2 | `QuestionnaireGenerator` | `day2_questionnaire_ms`  |
| Day 3 | `ContextBuilder`         | `day3_context_ms`        |
| Day 4 | `PromptOptimizer`        | `day4_optimization_ms`   |
| Day 5 | `PromptOptimizer`        | Aggregation + attachment |

Only **Day 4** aggregates metrics and attaches them to `OptimizedPrompt`.

---

### Metrics Attachment

Metrics are attached directly to the optimized prompt:

```python
optimized_prompt.metrics = EngineMetrics(...)
```

This ensures:

- Backend can store them
- Frontend can display them
- No hidden global state

---

### Example Output (Validated)

```text
Day 1 – Intent analysis (ms): 1937
Day 2 – Questionnaire generation (ms): 12783
Day 3 – Context building (ms): 0
Day 4 – Optimization only (ms): 3896
End-to-end processing time (ms): 18616
Structural completeness: 5 / 5
Clarifications used: 7 / 7
Transformation type: generic_prompt_authored
```

---

### What Day 5 Explicitly Does NOT Do

- ❌ No prompt “quality score”
- ❌ No word-count based improvement
- ❌ No semantic grading
- ❌ No comparison to original prompt
- ❌ No token-level analysis (yet)

These are **intentional exclusions** to keep metrics honest.

---

### Why This Matters

Day 5 ensures Promptly v2:

- Does not mislead users
- Can explain its behavior
- Can scale to enterprise use
- Can be debugged in production
- Can evolve metrics safely in the future

This is **foundational infrastructure**, not a cosmetic feature.

# Token Usage Tracking & Session Aggregation

---

## 1. Purpose

Day 5 introduces **internal token usage tracking** across the Promptly engine.

This work is **not user-facing**. It exists to support:

- Cost analysis
- Model usage analytics
- Per-session token accounting
- Future database persistence
- Visualization via Metabase or similar BI tools

No UI decisions are enforced at this layer.

---

## 2. Design Principles

### 2.1 Observational, Not Authoritative

Token usage tracking is **best-effort** and **observational**:

- It does **not** influence engine behavior
- It does **not** affect outputs
- Failure to capture tokens must **never** break execution

### 2.2 Session-Scoped, Not Request-Scoped

Token usage must be accumulated **incrementally across a session**, not only at
the end.

This is critical because:

- Users may abandon after Day 1 or Day 2
- Tokens consumed up to that point must still be tracked

### 2.3 Engine-Only Responsibility

The engine:

- Emits token usage events
- Aggregates them in memory

The backend (future):

- Assigns session IDs
- Persists aggregated data to the database

---

## 3. New Concepts Introduced

### 3.1 TokenUsageEvent

**File:** `metrics/token_usage_event.py`

A single immutable record describing token usage for **one LLM call**.

**Fields (conceptual):**

- `stage`: logical engine stage (`intent_analysis`, `questionnaire`,
  `optimizer`)
- `model`: model name (e.g. `gpt-4o-mini`)
- `prompt_tokens`
- `completion_tokens`
- `total_tokens`
- `timestamp`

This is the **atomic unit** of token accounting.

---

### 3.2 Token Extraction (LLM-Level)

**File:** `metrics/token_extractor.py`

Responsible for extracting token usage from an LLM response.

Key characteristics:

- Works on raw `llm_response`
- Handles missing metadata gracefully
- Returns `TokenUsageEvent | None`

This logic is intentionally **isolated**, so:

- Model/provider changes affect one place
- Chains do not need to know extraction details

---

## 4. SessionTokenAggregator

**File:** `metrics/session_token_aggregator.py`

### 4.1 Responsibility

An **in-memory accumulator** of token usage events for a single user session.

It is:

- Append-only
- Order-preserving
- Stateless with respect to persistence

### 4.2 Why It Lives in `metrics/`

Even though it feels “session-like”, it is **not an analyzer** because:

- It does not run engine logic
- It does not orchestrate steps
- It does not depend on prompt semantics

It strictly **aggregates metrics**, so `metrics/` is correct.

---

### 4.3 Public API

```python
add(event: TokenUsageEvent) -> None
all_events() -> List[TokenUsageEvent]
total_tokens() -> int
tokens_by_stage() -> dict[str, int]
tokens_by_model() -> dict[str, int]
```

These methods are intentionally **read-only** and side-effect free (except
`add`).

---

## 5. Changes to Chains (Day 5)

### 5.1 Why Chains Were Modified

Previously, chains returned only parsed outputs.

To track tokens:

- We must intercept the **raw LLM response**
- LangChain abstractions hide token metadata
- Therefore, we **invoke the LLM directly**

---

### 5.2 Updated Chain Contract

All LLM-backed chains now follow this pattern:

```python
result, token_event = chain.run(...)
```

Where:

- `result` is the domain-specific output
- `token_event` is `TokenUsageEvent | None`

---

### 5.3 Chains Updated

#### IntentAnalysisChain

- Builds messages manually
- Calls `self.llm.invoke(messages)`
- Extracts token usage
- Parses structured output
- Returns `(IntentAnalysisResult, TokenUsageEvent | None)`

#### QuestionnaireChain

- Routes prompt by domain
- Invokes LLM directly
- Extracts token usage
- Parses `QuestionnaireResponse`
- Returns `(questions, TokenUsageEvent | None)`

#### PromptOptimizerChain

- Selects optimizer master prompt
- Invokes LLM directly
- Extracts token usage
- Returns `(OptimizedPrompt, TokenUsageEvent | None)`

---

## 6. Analyzer-Level Integration

Analyzers are responsible for:

- Measuring **time**
- Surfacing **token events**
- Aggregating tokens into the session collector

They **do not** persist data.

---

### 6.1 IntentAnalyzer (Day 1)

**Returns:**

```python
(intent, day1_intent_ms, token_event)
```

Responsibilities:

- Time intent analysis
- Return token usage for aggregation
- Remain unaware of session storage

---

### 6.2 QuestionnaireGenerator (Day 2)

**Returns:**

```python
(questions, day2_questionnaire_ms, token_event)
```

Responsibilities:

- Enforce question cap
- Measure questionnaire generation time
- Surface token usage

---

### 6.3 ContextBuilder (Day 3)

- No LLM calls
- No token usage
- Deterministic
- Time fixed to `0 ms`

This is intentional and documented.

---

### 6.4 PromptOptimizer (Day 4)

**Returns:**

```python
(optimized_prompt, token_event)
```

Responsibilities:

- Measure Day 4 optimization time
- Aggregate Day 1–4 timings into end-to-end metrics
- Attach metrics to `OptimizedPrompt`
- Optionally push token events into `SessionTokenAggregator`

The optimizer **does not own the session**, it only cooperates with one if
provided.

---

## 7. Manual Test (Day 5C)

The manual test validates:

- Token events emitted at all 3 LLM stages
- SessionTokenAggregator accumulates incrementally
- Token breakdown by stage
- Token breakdown by model
- Metrics remain correct and independent

The test intentionally simulates:

- A full happy-path session
- With mocked user answers
- Without any backend or database

---

## 8. Why Token Usage Is NOT Stored Yet

Token usage is **logged and aggregated only**.

Persistence is intentionally deferred because:

- No DB schema exists yet
- No backend session lifecycle exists yet
- Engine must remain backend-agnostic

When the backend is introduced:

- A session ID will be injected
- Aggregator contents will be flushed to DB
- No engine code changes required

---

## 9. Invariants Introduced (IMPORTANT)

From Day 5 onward, the following **must never be violated**:

1. Every LLM-backed chain returns `(result, token_event)`
2. Token extraction failures must never crash execution
3. Aggregation is incremental, not end-of-session only
4. Engine does not persist metrics
5. ContextBuilder never emits tokens

Breaking any of these requires **explicit documentation updates**.

---

## 10. Status

✅ Token usage tracked per LLM call ✅ Session-level aggregation works ✅ Time
metrics remain accurate ✅ Engine remains backend-agnostic ✅ Ready for DB +
backend integration

---

## Extension Points (Future Sections)

The following sections are **intentionally left to append later**:

- Prompt versioning
- Evaluation hooks
- Cost persistence

**Do NOT modify earlier sections when extending this document.** Append new
sections only.
