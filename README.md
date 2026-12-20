# Where does an AI agent's energy go?

An animated 3D explainer, built with React, Three.js and GSAP, of the findings from your **Agent Energy Profiler**. This README is also a study guide: it explains every concept the app shows, with screenshots, so you can revise without running it.

> **Honesty note.** The numbers come from your profiler runs: CPU-time energy *estimates* with randomly initialised models of the real Qwen2.5 sizes. The **ratios** between models are meaningful; the exact joules are approximate. Chapter 6's numbers are illustrative only; measuring them for real is your experiment.

---

## Contents

0. [Run the app](#0-run-the-app)
1. [The agent loop: one question, many LLM calls](#1-the-agent-loop-one-question-many-llm-calls)
2. [Prefill vs decode: reading is cheap, writing is expensive](#2-prefill-vs-decode-reading-is-cheap-writing-is-expensive)
3. [Model size: bigger model, more energy, but not proportionally](#3-model-size-bigger-model-more-energy-but-not-proportionally)
4. [The KV cache: don't re-read what you already read](#4-the-kv-cache-dont-re-read-what-you-already-read)
5. [Context length and attention design (MHA vs GQA)](#5-context-length-and-attention-design-mha-vs-gqa)
6. [Your research idea: energy-aware routing](#6-your-research-idea-energy-aware-routing)
7. [How energy is measured (and why yours are estimates)](#7-how-energy-is-measured-and-why-yours-are-estimates)
8. [Glossary](#8-glossary)
9. [Self-test questions](#9-self-test-questions)
10. [How the code works](#10-how-the-code-works)

---

## 0. Run the app

```bash
cd /home/samikhan/Desktop/research/energy-flow-visualizer
npm install      # first time only (already done)
npm run dev
```

Open **http://localhost:5180**.

| Control | What it does |
|---|---|
| **Space** | Play / pause |
| **← →** | Previous / next chapter |
| Drag / scroll | Rotate / zoom the 3D view |
| Progress bar | Click to jump to any moment |
| **0.5×** | Slow motion for studying |

**Deep links.** `?chapter=2&t=6.3` opens chapter 2 paused at second 6.3, and `?chapter=3&at=1` opens chapter 3 paused at its end. Use these to come back to an exact moment.

**How to read the screen.** The left panel holds the explanation, a live **NOW** caption that says what the animation is doing at this moment, the energy meters, what to watch for, and a "professor might ask" question. The 3D scene is on the right.

**Colour code used everywhere:**

| Colour | Meaning |
|---|---|
| 🟦 Blue cubes | Tokens being **read** (the prompt / input) |
| 🟧 Orange cubes | Tokens being **written** (generated output) |
| 🟪 Purple cubes | **Model weights** (parameters) stored in memory |
| 🟠 Orange particles / glow | **Energy**: weights moving from memory, maths in the compute core |
| 🟩 Green | **KV cache** (stored keys and values), or a tool call |

---

## 1. The agent loop: one question, many LLM calls

![Chapter 1: the Think station sends an energy stream into the LLM core](docs/screenshots/1-agent-loop-think.png)

### The concept

A **chatbot** answers with **one** LLM call: question in, answer out.

An **agent** (for example a **ReAct** agent, short for *Reason + Act*) works in a **loop**:

1. **Think**: the LLM reads the whole conversation so far and decides what to do next. **This is a full LLM call.**
2. **Act**: it calls a **tool** (a calculator, a search, a database lookup).
3. **Observe**: the tool's result is **appended to the conversation**.
4. Back to **Think**, with a *longer* conversation to read this time.
5. When it knows enough, it writes the **final answer**: one more LLM call.

### What the animation shows

- The orb is the agent's current state, travelling round the loop.
- Only **Think** and **Answer** send an energy stream into the **LLM core**, and only then does the meter jump.
- **Act: call tool** barely moves the meter: running a calculator costs almost nothing next to running a neural network.

![Chapter 1, end: 21 LLM calls ≈ 293 J for the benchmark](docs/screenshots/1-agent-loop-end.png)

At the end the counter fast-forwards to your real benchmark: **21 LLM calls ≈ 293 J** on the 0.5B model.

### Why it matters

- **One user request becomes many LLM calls**, and how many depends on the task. That is why measuring energy *per LLM call* (what most papers do) misses the real cost of agents.
- Every loop makes the conversation longer, so each later call has **more to read** (see chapters 4 and 5).
- The right unit is **energy per successful task**: total energy of all the calls (and retries) needed to actually get the right answer.

> **Professor might ask:** *Why is measuring energy per LLM call not enough for agents?*
> Because the number of calls per task varies. A model that is cheaper per call but needs more steps, or more retries after mistakes, can cost **more per task**. So you report energy per *successful* task.

---

## 2. Prefill vs decode: reading is cheap, writing is expensive

This is **the most important concept** in the whole project. Every LLM call has two phases.

### Phase 1: Prefill (reading the prompt)

![Chapter 2: prefill, all prompt tokens enter the core together while one stream of weights flows from memory](docs/screenshots/2-prefill.png)

- All the **prompt tokens** (blue) go through the model **together**, as one big batch.
- The model's **weights** (purple, in memory) are streamed to the compute units **once**, and that single trip is **shared by every prompt token**.
- This is one large matrix multiplication. The hardware is kept busy doing maths, so prefill is **compute-bound**.

### Phase 2: Decode (writing the answer)

![Chapter 2: decode, a full weight stream for every single generated token](docs/screenshots/2-decode.png)

- The model writes **one token at a time** (orange).
- To make **each** new token, **all** the weights must travel from memory to the compute units **again**.
- The new token is then **fed back in** as input for the next one. That's why it can't write a whole sentence at once: token *n+1* depends on token *n*.
- The maths per token is small, but moving gigabytes of weights per token is slow. The hardware mostly **waits for memory**, so decode is **memory-bandwidth-bound**.

![Chapter 2, end: decode ≈174 units vs prefill ≈10 units](docs/screenshots/2-end.png)

### Your numbers

| | Result from your profiler |
|---|---|
| Cost of 1 generated token vs 1 prompt token | **≈29×** |
| Share of total agent energy spent decoding | **89%** |
| Tokens read vs written | the agent read ~**4×** more tokens than it wrote, yet writing still dominated |

### Why it matters for agents

Agents "think out loud": long reasoning text, plans, tool-call formats. **Every word an agent writes is decode**, the expensive phase. Verbose reasoning is the main energy cost, so shorter outputs, or a smaller model for simple steps, save the most.

> **Professor might ask:** *Why does a generated token cost ~29× a prompt token?*
> Prefill processes all prompt tokens in one batched pass, so loading the weights once is shared across many tokens (compute-bound). Decode makes one token per pass, so every token pays the full cost of moving all the weights from memory (memory-bandwidth-bound).

---

## 3. Model size: bigger model, more energy, but not proportionally

![Chapter 3: a hot wave sweeps every weight of both models for each token](docs/screenshots/3-model-size-wave.png)

### The concept

- A model's size is its number of **parameters** (weights). Qwen2.5-**0.5B** has ~0.49 billion; Qwen2.5-**1.5B** has ~1.54 billion: **3.1× more**.
- Each new token passes through **every** weight, costing about **2 floating-point operations per parameter**. In the animation, every token sends a **hot wave through every cube**.
- So you would expect the 1.5B model to cost **3.1×** more energy per token.

### What you measured

![Chapter 3, end: 293 J vs 726 J, with the striped fixed-overhead part](docs/screenshots/3-model-size-end.png)

| Model | Energy for the same agent trace |
|---|---|
| Qwen2.5-0.5B | ≈ **293 J** |
| Qwen2.5-1.5B | ≈ **726 J** |
| Ratio | **2.5×**, not 3.1× |

### Why 2.5× and not 3.1×? Fixed overhead

```
energy per token  =  fixed overhead  +  (work proportional to parameters)
```

- About **0.2 J of every token** goes to work that **doesn't depend on model size**: the Python/PyTorch framework, sampling the next token, memory management, starting kernels.
- That overhead is the **striped part** of each bar. It is **≈30% of the small model's** bill but only **≈12% of the large model's**.
- A fixed cost that both models pay **dilutes the ratio**: 3.1× more maths becomes only 2.5× more energy.

### Why it matters for your research

**Switching to a smaller model saves less than its size suggests.** If you route easy steps to a 3× smaller model, you won't save 3×, because the overhead stays. Your router has to account for this.

> **Professor might ask:** *Why did the 1.5B model use 2.5× the energy and not 3.1×?*
> Energy per token = a fixed overhead (≈0.2 J/token, the same for both models) + work proportional to parameters. The overhead is 30% of the small model's cost but only ~12% of the large one's, so the ratio shrinks from 3.1× to 2.5×.

---

## 4. The KV cache: don't re-read what you already read

![Chapter 4: top lane reuses stored K/V, bottom lane recomputes every token every step](docs/screenshots/4-kv-cache.png)

### First: what attention needs

In a transformer, every token produces three vectors:

- **Query (Q)**: "what am I looking for?"
- **Key (K)**: "what do I contain?"
- **Value (V)**: "what information do I pass on if you pick me?"

To write a new token, its **query** is compared with the **keys of every earlier token**, and the matching **values** are mixed together. So writing token #100 needs K and V for tokens #1–#99.

### The KV cache

K and V of an old token **never change** once computed. So instead of recomputing them for every new token, the model **stores them**: that store is the **KV cache**.

| Top lane: WITH KV cache | Bottom lane: WITHOUT cache |
|---|---|
| Only the **newest** token is computed | **Every** earlier token is recomputed, every step |
| Old tokens' K/V (green blocks) are just **read** | The wave of recomputation grows with each step |
| Work per step stays small | Work per step grows with the conversation |

![Chapter 4, end: about 21% more energy without the cache](docs/screenshots/4-kv-cache-end.png)

### Your numbers

Re-reading the whole conversation each step instead of reusing the cache cost **19–23% more energy**. Agents have **long and growing** conversations, so cache reuse matters even more for them.

### The catch

The KV cache **costs memory**, and it **grows with context length**. Every new token must still **read the entire cache** from memory. That is chapter 5.

> **Professor might ask:** *What is the KV cache, and what is its downside?*
> It stores the keys and values of past tokens so they're not recomputed. It saves compute, but costs memory that grows with context, and every new token must still read the whole cache, so long contexts get more expensive per token.

---

## 5. Context length and attention design (MHA vs GQA)

![Chapter 5: the KV-cache towers grow with the context; the MHA tower is 7× taller](docs/screenshots/5-context-mid.png)

### Context length

The **context** is everything the model reads before writing: the prompt plus the whole conversation so far. As an agent loops, its context grows from ~128 tokens to thousands. A longer context means a **taller KV-cache tower**, and every new token must **scan the whole tower** (the glowing read-head).

### Attention design: MHA vs GQA

A model has many attention **heads** working in parallel (each looks for different patterns).

- **MHA (Multi-Head Attention):** every head has its **own** keys and values. The cache is big.
- **GQA (Grouped-Query Attention):** several query heads **share one** set of keys and values. The cache is much smaller. Qwen2.5 uses GQA.
- In your experiment the MHA cache was **7× larger** than the GQA cache.

![Chapter 5, end: at 4,096 tokens GQA costs +17–34% per token, MHA +47%](docs/screenshots/5-context-end.png)

### Your numbers (context 128 → 4,096 tokens)

| Design | Extra energy per new token |
|---|---|
| GQA models | **+17% to +34%** |
| MHA model | **+47%** |

This matches the main finding of Dr. Danish's paper on energy scaling across context lengths and attention architectures, so it's a strong point to bring up in your email or interview.

> **Professor might ask:** *Why does MHA get more expensive than GQA as context grows?*
> Each decode step reads the entire KV cache from memory. MHA stores separate K/V for every head (7× larger cache here), so far more memory traffic per token. GQA shares K/V across groups of heads and keeps the cache small.

---

## 6. Your research idea: energy-aware routing

![Chapter 6: the router sends easy steps to the small model, hard steps to the large model, tools skip the LLM](docs/screenshots/6-router-mid.png)

### The idea

Not every agent step is equally hard:

| Step type | Example | Where the router sends it |
|---|---|---|
| **E**: easy | pick a tool, format an answer | **small model** (0.5B) |
| **H**: hard | real multi-step reasoning | **large model** (1.5B) |
| **T**: tool | calculator, lookup | **no LLM at all** |

A lightweight **router** looks at each step and picks the **smallest model that can do it well**.

![Chapter 6, end: 210 J always-large vs 134 J with the router (illustrative)](docs/screenshots/6-router-end.png)

In this **made-up** example: always using the large model = **210 J**, with the router = **134 J** (about 36% less). The numbers use your measured 2.5× ratio but are **illustrative**.

### The catch, and why it's a real research question

- If the small model gets a step **wrong**, the agent **retries** or **fails**. Retries burn energy; failures waste all the energy spent so far.
- So comparing joules per call is misleading. The fair metric is **energy per successful task** (as in the A-LEMS paper's *Energy per Successful Goal*), reported **together with accuracy**.
- Your research question: **how much energy does step-level routing save per successful task, measured on real edge hardware?** This builds on Dr. Danish's review (section 5.3.1 names agentic-AI energy as an open problem), his context-length paper, and his Q-EAR work on energy-aware model selection.

### Next experiment

1. Run the real agent with Ollama on **50 GSM8K questions** using 0.5B, 1.5B and 7B.
2. Record energy for **each step** and whether the task was solved.
3. Report **energy per successful task** for each model, then for a simple router.

> **Professor might ask:** *What's the risk of routing to a small model, and how do you measure it fairly?*
> The small model may fail hard steps, causing retries or wrong answers. So you measure energy per successful task together with accuracy, not joules per call.

---

## 7. How energy is measured (and why yours are estimates)

| Method | What it measures | Notes |
|---|---|---|
| **RAPL** (Intel/AMD) | CPU package and DRAM energy from hardware counters | Real measurement on Linux (`/sys/class/powercap`); may need permissions |
| **NVML** (NVIDIA) | GPU power draw, integrated over time | Real measurement for GPUs |
| **CPU-time estimate** | CPU seconds × an assumed power per core | **What your profiler used** (no power sensors or GPU in that workspace) |
| **External power meter** | Wall-socket power of the whole device | Most honest for edge devices like a Raspberry Pi |

Because your numbers are **CPU-time estimates**, you can trust **comparisons** (2.5×, 29×, +21%) more than absolute joules. Say this openly; in an energy lab, knowing the difference between *measured* and *estimated* energy is a sign you understand the field.

---

## 8. Glossary

| Term | Meaning |
|---|---|
| **Token** | A piece of text the model reads or writes (a character, or part of a word) |
| **Parameter / weight** | A learned number inside the model; 0.5B = 500 million of them |
| **Inference** | Running a trained model to get outputs (as opposed to training it) |
| **Prefill** | Processing the whole prompt in one batched pass |
| **Decode** | Generating output one token at a time |
| **Compute-bound** | Limited by how fast the hardware can do maths |
| **Memory-bandwidth-bound** | Limited by how fast data (weights, cache) moves from memory |
| **Attention** | How a token gathers information from earlier tokens (queries, keys, values) |
| **KV cache** | Stored keys and values of past tokens, reused for every new token |
| **Context length** | How many tokens the model reads before writing |
| **MHA / GQA** | Multi-Head vs Grouped-Query Attention; GQA shares K/V across heads to shrink the cache |
| **ReAct agent** | An LLM that alternates Reasoning and Acting (tool calls) in a loop |
| **Router** | A small component that picks which model handles each step |
| **Energy per successful task** | Total energy of all calls and retries ÷ tasks actually solved |
| **Fixed overhead** | Per-token cost that doesn't depend on model size (framework, sampling) |

---

## 9. Self-test questions

Answer out loud without notes. If you get stuck, re-watch that chapter at 0.5×.

1. Why does one agent request become many LLM calls?
2. Explain prefill and decode in two sentences each.
3. Why is a generated token ~29× more expensive than a prompt token?
4. Why did 3.1× more parameters give only 2.5× more energy?
5. What do query, key and value mean?
6. What does the KV cache save, and what does it cost?
7. Why does a longer context make every new token more expensive?
8. What is the difference between MHA and GQA, and which one does Qwen2.5 use?
9. Why must you report energy per *successful* task for a router?
10. Which of your numbers are estimates, and how would you measure them for real?

---

## 10. How the code works

```
src/
├── App.jsx               the left panel, NOW captions, energy meters, playback controls, deep links
├── styles.css            dark glass UI
├── scene/
│   ├── Stage.js          Three.js renderer, camera, orbit controls, bloom glow, render loop
│   └── parts.js          reusable 3D pieces: token cubes, weight grids, energy streams, compute core, labels
└── chapters/
    ├── 1-agent-loop.js        each chapter = its text + a GSAP timeline
    ├── 2-prefill-decode.js
    ├── 3-model-size.js
    ├── 4-kv-cache.js
    ├── 5-context-attention.js
    └── 6-router.js
scripts/screenshots.mjs   regenerates the images in docs/screenshots (needs `npm run dev` running)
```

- **Three.js** draws the scene. Weight grids and particle streams use `InstancedMesh`, so hundreds of cubes and particles render cheaply. Colours brighter than 1.0 glow through the **UnrealBloom** post-processing pass.
- **GSAP** drives everything over time. Each chapter builds one paused `gsap.timeline()`. Every change (positions, glow, meter values, counters) is a tween inside that timeline, so play, pause, speed changes and seeking all work automatically.
- **React** renders the panel. The meters are updated straight from GSAP tweens (not React state) so they stay smooth at 60 fps.

To regenerate the screenshots after changing something:

```bash
npm run dev          # in one terminal
node scripts/screenshots.mjs
```
