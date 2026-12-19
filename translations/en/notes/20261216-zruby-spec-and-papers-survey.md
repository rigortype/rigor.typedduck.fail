---
title: "ZRuby (tenderlove/zruby) Specification and Referenced Papers — Implications for Rigor Typing"
description: "English translation of the survey of ZRuby's specification, typing design, and referenced papers, with implications for Rigor."
sourceSha: "bb048e34ceb89649198b6603f4ce4f8729353c99842b98fd1516b8540e668f12"
sourceCommit: "0744d47e7e68ce87462faa1d56957d126ceb3c19"
sourceDate: "2026-12-16T03:22:49+09:00"
translationStatus: "translated"
---

**Status:** research note, no design commitments.
**Date:** 2026-12-16.
**Sources surveyed:**

- Shallow-cloned `main` of [`tenderlove/zruby`](https://github.com/tenderlove/zruby) at `3ef3627cc4e4ee36a1906f025940d052d4ae8fbd` (2026-12-15 09:21 -0800, merge of PR #203). Read `README.md`, the four PDFs in `docs/` and the list in `docs/c-extensions.md`, the type- and SSA-related files in `src/frontend/`, `src/shape.zig`, and `Atom` and `TypeSet` in `src/object.zig`.
- Retrieved the bodies and comments of all 142 issues as of 2026-12-16 (87 open, 55 closed) via `gh issue view --json body,comments`, and searched for papers, DOIs, and external URLs. Scanned only the body external URLs of the 73 PRs. No paper citations were found; the only external URLs were AI review badges, `femto/egg`, and `claude.com`.
- Verified each paper's bibliographic metadata against the Crossref API (`api.crossref.org/works/<DOI>`). Confirmed abstracts by reading the text in either the PDFs bundled with ZRuby, author-repository PDFs, or author websites.

On the Rigor side, consulted `docs/adr/0-concept.md`, `docs/adr/1-types.md` (§ "Subtyping and Gradual Consistency Are Separate", § "Fact Stability and Mutation Effects"), `docs/adr/4-type-inference-engine.md` (Slice 5), `docs/adr/5-robustness-principle.md`, `docs/adr/58-ivar-field-typing.md`, `docs/adr/135-mutable-value-floor.md`, `docs/adr/140-overload-selection-by-reach.md`, `CONTEXT.md`, `docs/internal-spec/effect-summaries.md`, and `lib/rigor/inference/closure_escape_analyzer.rb`. Avoided duplicating the three existing paper reviews (see §4.0 below).

---

## 1. ZRuby Overview

- **What it is:** A Ruby implementation written in Zig, using Prism as the parser and MMTk for GC, targeting Ruby master (4.1). Its object relationships and internal layout are close to CRuby ([README § Description](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/README.md)).
- **Motivation and goals:** Originally written as a testbed for compiler techniques before bringing them into ZJIT. It now aims to be a Ruby implementation making "language-level trade-offs"—trading away parts of the language for speed or ease of implementation. Rather than 100% CRuby compatibility, it targets high compatibility with common code and idioms. For speeding up large apps, it aims to combine AOT over large compilation units with speculative JIT for dynamic code (same README).
- **Architecture (README § Architecture):**
  - The VM is a register-based bytecode interpreter. RTL instructions are fixed-width 64-bit, with 19 registers (16 allocatable, 3 scratch).
  - The compiler builds HIR (an SSA CFG) from the Prism AST using Braun et al.'s SSA construction algorithm. Optimization and register allocation (Wimmer's linear scan with lifetime holes) both run on HIR, which is then lowered to LIR and encoded. There is also a lifter from LIR back to HIR.
  - Types come from a "type lattice" and RBS comments on built-in classes (`tool/gentypes/main.zig` parses RBS at build time to build tables).
- **Status:** According to README § Roadmap, CRuby's `btest` passes aside from 7 known failures, and about 2,970 of roughly 3,790 `ruby/spec` files run in CI. The README itself acknowledges it is slower than CRuby. The roadmap has four phases: Phase 1 (compatibility), Phase 2 (optimizing compiler: #13–#19), Phase 3 (closed-world compilation #22, AOT #25, speculative JIT #26), and Phase 4 (FFI, `ZRuby::Types.of`, etc.).
- **Development model:** PRs are only accepted from vouched contributors (README § Contributing). Most issues (#29–#131) are per-directory burn-down tickets for `ruby/spec`.

## 2. Specification & Design (Focusing on Typing)

### 2.1 Intentional Incompatibilities with CRuby (README § Incompatibilities with CRuby)

All of these are decisions to trim language degrees of freedom for optimization.

| Decision | Details | Effect on typing / optimization |
| --- | --- | --- |
| No aliased calls to `eval` / `binding` | Calls via `alias my_eval eval` are errors | Allows optimizing local variables in ways CRuby cannot |
| String encodings limited to UTF-8 and binary | `force_encoding("Shift_JIS")` is rejected | Simplifies string representation |
| String literals frozen by default | Opt out with `# frozen_string_literal: false` | Immutability fact |
| `Time` is immutable | `Time#utc` etc. return new instances | Same as above |
| **Enforce RBS comments** | `#: (Integer) -> String` checked at compile time if possible, otherwise at runtime; failure is an unrescuable fatal error | Elevates type annotations into "trusted facts" |
| **No redefining built-in methods** | Monkey-patching `Integer#+` etc. is disallowed (relaxed with `ZRUBY_RELAXED=1`) | Becomes a premise for constant folding and static binding |
| `# @frozen` / `# @final` | `@frozen` forbids method redefinition; `@final` forbids subclass overrides and (on a class) inheritance | Grounds static binding (lazy bind in #13) |

### 2.2 Type Lattice (`src/frontend/type_lattice.zig`, `src/object.zig`)

- **Value types are `TypeSet`:** A pair of an atom set (`fixnum`, `bignum`, `flonum`, `heap_float`, `symbol`, `nil`, `true_`, `false_`, `string`, `array`, `hash`, `object`, etc.) and a class fact `Class = any | inexact(name) | exact(name)` (`Atom` and `TypeSet` in [`src/object.zig`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/src/object.zig)). At join points, `exact` survives only when both sides are `exact` (`Class.join`). Because representation (atom) and class name are kept separate, guards can check the same set at runtime via `Value.atomOf`.
- **Return-type rule from RBS overloads (`ReturnTable.get`):** Looks up the return type of a statically bound call from built-in RBS. A comment in the source states that it joins the return types of overloads whose parameter atoms overlap the arguments, *only* when the overlapping overloads **cover all** atoms of each argument; otherwise it joins the return types of all overloads of the same arity. The comment explains that "taking the first match is unsound (`Array#*` is `(Integer) -> Array | (String) -> String`)" because arguments may take unannotated paths (`coerce` or implicit conversions).
- **Static type errors only on "empty intersection" (`checkTypes`):** Emits a compile-time `expected X, got Y` only when the intersection of the `checkdecl` input type and the declared type is empty and the input type is not ⊥. The same applies when a statically bound call matches no overload. Everything else is deferred to runtime checks.
- **Narrowing via guards:** If an identical `guardtype` for the same value dominates, it aliases it ("a test on one read narrows other reads"), and places narrowed `guardtype`s at the start of branches reachable only under `cond` (comments near lines 584 and 651 of `type_lattice.zig`).
- **`Kernel#is_a?` and `Module#===` are final**, so in sealed code they can be folded regardless of the receiver's class.

### 2.3 Enforcing Declared Types and Ivar Types (README § Types, #14, #24)

- Ivar types are written in Sorbet's RBS comment syntax: `#:` above `attr_*` or `#:` trailing an assignment in `initialize`, and the type applies class-wide. If the **first** top-level write in `initialize` is a direct assignment from a typed parameter, it inherits that parameter's type. One type per ivar; duplicate declarations are errors (README).
- `Array[Integer]` and `Hash[String, Integer]` **check their bound type arguments on every store**. Arrays/Hashes bound with type arguments cannot have ivars (README).
- **#14 "Track implicit types on instance variables"** ([issue](https://github.com/tenderlove/zruby/issues/14)) plans to track undeclared ivar types via shapes. It raises the following design questions:
  - Where to store facts: per shape transition, per class, or both? Objects of the same class can follow different shape paths.
  - What to record: a `TypeSet` that widens on each store. `@foo` is `{nil, B}` before assignment and `B` afterward.
  - **Soundness without deopt:** Because AOT is assumed, storing a different type later must not break code compiled under narrower facts. Three options: guards with a slow path, dependency tracking with recompilation, or trusting facts only for trusted code and `@frozen` / `@final`.
  - Uninitialized reads: unless every constructor path assigns the ivar, `nil` stays in the set.
  - Cross-references #13 (exact class facts) and cites the papers listed below in its Prior art section.
- **#24** ([issue](https://github.com/tenderlove/zruby/issues/24)) covers exposing `ZRuby::Types.of`. It notes as a bug that overloads are currently flattened into `Integer | String` ("`go(1)` can never return Integer"). How to represent unions, generics, `untyped`, and `void` as runtime type objects remains open.

### 2.4 Shapes (`src/shape.zig`)

A shape transition represents the slot an ivar occupies. Plain ivars are keyed by name, declared ivars by their position in `DeclTable`. The declaration itself and type parameters bound at allocation also ride on the edge (comments at lines 82–87 of `shape.zig`). If a class adds too many second-or-later child shapes, the object falls back to "complex" (line 16). #14 proposes also recording "the type of the stored value" on these transitions.

### 2.5 Flow Analysis, Effects, and Escape

- **SSA construction:** Braun et al.'s method (`src/frontend/scope.zig`, `compiler.zig`). Trivial phis are eliminated to a fixed point (line 375 of `scope.zig`), and loop headers are sealed once latches are filled (`memory_ssa.zig`).
- **MemorySSA:** After the CFG is built, builds SSA for memory accesses using the same Braun et al. algorithm (line 36 of [`src/frontend/memory_ssa.zig`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/src/frontend/memory_ssa.zig)). Printing follows LLVM's `-print-memoryssa` (`src/printers/ascii.zig`).
- **Allocation-site heaps (`src/frontend/heap_ssa.zig`):** Assigns a private heap to newly allocated mutable containers and propagates escape. Stores to non-escaping heaps are unobservable and eliminated.
- **#15 "Captured locals stay env-resident in loops"** ([issue](https://github.com/tenderlove/zruby/issues/15)): Once a block captures a local, all subsequent reads and writes go through `env`, because the compiler must assume `Array#each` might retain the block. The proposed fix—knowing that "a block passed to a method that only `yield`s (trusted builtins, RBS, or `&blk` escape analysis) does not outlive the call"—is the exact same question as Rigor's closure escape classification (§4.2).
- **#16** (inliner) and **#17** (GVN via Briggs/Cooper/Simpson DVNT) note that "only pure, typed instructions are eligible for merging; a dynamic `call ... %+` must not be merged unless its effects are known to be pure."
- **#22** (closed-world compilation) takes an entire gem or app as a unit and frames as design questions how far to forbid `eval`, class reopening, `const_set`, monkey patching, etc., within that unit.

## 3. Referenced Papers

"Cited in" gives the source on the ZRuby side. Bibliographic details were verified against Crossref and the title pages of the papers themselves.

| # | Paper (Authors / Venue / Year / Link) | Verification | Cited in ZRuby | Use in ZRuby |
| --- | --- | --- | --- | --- |
| P1 | **An Object Storage Model for the Truffle Language Implementation Framework** — Andreas Wöß, Christian Wirth, Daniele Bonetta, Chris Seaton, Christian Humer, Hanspeter Mössenböck / PPPJ '14, pp. 133–144 / 2014 / [doi:10.1145/2647508.2647517](https://doi.org/10.1145/2647508.2647517) | Verified (Crossref, bundled PDF title page) | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14), [`docs/pppj14-om.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/pppj14-om.pdf) | Gives each shape property a typed location and transitions to a new shape when the type widens. Cited as the closest precedent for #14's "record types on transitions" idea |
| P2 | **Efficient and Thread-Safe Objects for Dynamically-Typed Languages** — Benoit Daloze, Stefan Marr, Daniele Bonetta, Hanspeter Mössenböck / OOPSLA 2016, pp. 642–659 / 2016 / [doi:10.1145/2983990.2984001](https://doi.org/10.1145/2983990.2984001) | Verified (Crossref, KAR author manuscript) | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14) | Extends the same shape model with shared/thread-safe objects. Cited as reference for how typed locations interact with concurrent writes |
| P3 | **Specialising Dynamic Techniques for Implementing the Ruby Programming Language** — Chris Seaton / PhD thesis, University of Manchester / 2015 / [PDF](https://chrisseaton.com/phd/specialising-ruby.pdf) | Verified (PDF title page: "A thesis submitted to the University of Manchester … 2015") | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14) | Cited as material explaining TruffleRuby's object model and typed ivar storage in a Ruby context |
| P4 | **Storage Strategies for Collections in Dynamically Typed Languages** — Carl Friedrich Bolz, Lukas Diekmann, Laurence Tratt / OOPSLA '13, pp. 167–182 / 2013 / [doi:10.1145/2509136.2509531](https://doi.org/10.1145/2509136.2509531) | Verified (Crossref, bundled PDF title page) | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14), [`docs/2509136.2509531.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/2509136.2509531.pdf) | Cited as applying the same idea to collection element types rather than object fields |
| P5 | **Value Numbering** — Preston Briggs, Keith D. Cooper, L. Taylor Simpson / Software: Practice and Experience 27(6), pp. 701–724 / 1997 / [doi:10.1002/(SICI)1097-024X(199706)27:6<701::AID-SPE104>3.0.CO;2-0](https://doi.org/10.1002/(SICI)1097-024X(199706)27:6%3C701::AID-SPE104%3E3.0.CO;2-0) | Bibliographic details verified (Crossref); body unread (Wiley paywall) | [#17](https://github.com/tenderlove/zruby/issues/17) | Plan to implement GVN via hash-based Dominator-based Value Numbering (DVNT, Figure 4) |
| P6 | **Simple and Efficient Construction of Static Single Assignment Form** — Matthias Braun, Sebastian Buchwald, Sebastian Hack, Roland Leißa, Christoph Mallon, Andreas Zwinkau / CC 2013, LNCS 7791, pp. 102–122 / 2013 / [doi:10.1007/978-3-642-37051-9_6](https://doi.org/10.1007/978-3-642-37051-9_6) | Verified (Crossref, author PDF) | [README § Compiler](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/README.md) (links to [PDF](https://c9x.me/compile/bib/braun13cc.pdf)), `src/frontend/scope.zig`, `compiler.zig`, `memory_ssa.zig`, `src/backends/vm/lift.zig` | Builds SSA HIR directly from AST. Also used for MemorySSA construction and lifting LIR back to HIR |
| P7 | **Linear Scan Register Allocation on SSA Form** — Christian Wimmer, Michael Franz / CGO '10, pp. 170–179 / 2010 / [doi:10.1145/1772954.1772979](https://doi.org/10.1145/1772954.1772979) | Verified (Crossref, bundled PDF title page) | [`docs/1772954.1772979.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/1772954.1772979.pdf), `src/frontend/function.zig` ("Paper Figure 4", "Wimmer CFG") | Live-interval construction (backward pass) and loop detection on HIR |
| P8 | **Optimized Interval Splitting in a Linear Scan Register Allocator** — Christian Wimmer, Hanspeter Mössenböck / VEE '05, pp. 132–141 / 2005 / [doi:10.1145/1064979.1064998](https://doi.org/10.1145/1064979.1064998) | Verified (Crossref, bundled PDF title page) | [`docs/p132-wimmer.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/p132-wimmer.pdf), `src/backends/regalloc.zig` ("Wimmer Figure 2/4/5", "Paper §5.2") | Core linear scan (`freeUntilPos`, `nextUsePos`, spilling, register hints) |
| P9 | **A Simple, Fast Dominance Algorithm** — Keith D. Cooper, Timothy J. Harvey, Ken Kennedy / Rice Computer Science TR-06-33870 / no year in PDF / [PDF](https://c9x.me/compile/bib/quickdom.pdf) | Title, authors, TR number verified on PDF cover; journal bibliographic details unverified (§5) | Line 5 of [`src/frontend/dominators.zig`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/src/frontend/dominators.zig) | Dominator tree (premise for GVN #17, guard aliasing, and MemorySSA) |
| P10 | **Detecting Equality of Variables in Programs** — Bowen Alpern, Mark N. Wegman, F. Kenneth Zadeck / POPL '88, pp. 1–11 / 1988 / [doi:10.1145/73560.73561](https://doi.org/10.1145/73560.73561) | Bibliographic details verified (Crossref); ZRuby only refers to it by the abbreviation "AWZ" without citing the title | [#17](https://github.com/tenderlove/zruby/issues/17) ("unlike the partitioning (AWZ) approach") | Mentioned as the rejected alternative (partitioning value numbering) |

**Non-paper prior art** (cited in #14; omitted from the table because they are not papers): the V8 blog posts [The story of a V8 performance cliff in React](https://v8.dev/blog/react-cliff) (2019) and [Fast properties in V8](https://v8.dev/blog/fast-properties) (2017)—recording field representations and (for `HeapObject`s) field maps on maps, deprecating maps and lazily migrating when types widen, and invalidating dependent code. Other non-paper references include LLVM's MemorySSA notation (`ascii.zig`), a port of ZJIT's parallel copy (`src/utils/parcopy.zig`), and SpiderMonkey's iongraph JSON format (`src/printers/iongraph.zig`).

## 4. Implications for Rigor

### 4.0 Differences in Premises and Relation to Existing Reviews

ZRuby is an **optimizing compiler**, whereas Rigor is a **gradual checker that weights false positives more heavily than soundness** (ADR-0, ADR-5, ADR-1 § "Trinary Certainty"). The premises differ as follows:

- **Opposite direction of soundness.** ZRuby's facts exist to guarantee that optimizations preserve behavior; if a fact is wrong, it causes a fatal error or deopt. In Rigor, a wrong fact becomes a false positive on a valid program. ZRuby's "safety of narrow facts" must be translated in Rigor to "do not use narrow facts as fuel for false positives."
- **Runtime information.** P1–P4 all assume either runtime profiling or runtime representation switching (deopt or migration). Because Rigor has no runtime involvement (ADR-0 § 1 "Zero Runtime Overhead"), only data structures and empirical findings can carry over.
- **Closed world.** ZRuby forbids redefining built-in methods and obtains static binding from `@final` and (eventually) closed-world units. Rigor leaves reopening and surface writes open ("reopening" and "surface write" in `CONTEXT.md`). Rigor cannot borrow ZRuby's folding premises as-is.

Among existing paper reviews, [Matsumoto & Minamide 2010](../20260518-matsumoto-2010-cfa-rigor-review/) covers Ruby CFA, [Ren et al. 2013](../20260712-ren-2013-ruby-type-checker-rigor-review/) covers rtc's runtime type checking, and [TypeProf internals survey](../20260531-typeprof-internals-survey/) covers whole-program abstract interpretation. None overlaps with this set of papers (object models, collection representations, SSA, and value numbering). ZRuby's stance of "enforcing RBS at runtime" is in the same lineage as Ren 2013's rtc, so the points from that review (what it means to turn annotations into runtime contracts) apply directly.

### 4.1 Theme A — Object Field Types (Ivars) and Shapes

**P1 Wöß et al. 2014 (Truffle OSM) — Rating: High**
One-line reason: The data structure of "holding ivar types as per-field location types that monotonically generalize on stores" can supply the axis Rigor's class-ivar index lacks—which construction path produced that type.

- Verified in the text: A shape maps property names to locations; changing the set of properties creates a new shape, with successor shapes shared via a transition map (PDF § 3). Locations are typed as int, long, double, boolean, or Object. According to #14's summary, storing an incompatible type transitions to a new shape with a more general location.
- Landing spot in Rigor: [`docs/adr/58-ivar-field-typing.md`](../../adr/58-ivar-field-typing/) assumes the class-ivar pre-pass merges `@x = …` flow-insensitively across the whole class, and decides not to use **declaration-sourced nil** (nil coming from the ctor seed and from merging writes across methods) as fuel for diagnostics (`"declaration-sourced"` in `CONTEXT.md` is the same term). Owned by `lib/rigor/inference/scope_indexer/class_ivar_index.rb` (`ClassIvarIndex.build_class_ivar_index` per `docs/agents/code-map.md`).
- Potentially transferable technique: Translating the shape-tree view—"objects of the same class acquire ivars along different paths"—into static analysis yields **per-constructor-path ivar sets and types**. #14's "Uninitialized reads … `nil` stays in the set unless every constructor path assigns the ivar" states the same problem as ADR-58's ctor definite assignment, in the different coordinate system of shape paths. Tracking types per path could increase the cases where Rigor can prove "`@next` is definitely assigned on objects constructed along this path."
- Non-transferable premise: Truffle deopts when a type widens. Rigor has no equivalent, so type generalization must join across all observed writes. ADR-58's own warning that increasing precision can worsen its FP class ("*adding* precision … would make the FP class worse") takes precedence.

**P2 Daloze et al. 2016 (thread-safe objects) — Rating: Low**
One-line reason: Object-model safety under concurrent writes is a VM implementation problem, not a static typing question.

- Verified in the text: Field reads require no synchronization; only writes to objects shared across threads are synchronized. Zero peak-performance overhead on thread-local objects, and 3% average overhead on parallel benchmarks (abstract).
- Point of contact with Rigor: The distinction of "treating only shared objects differently" resembles Rigor's distinction on the effects side between frame-owned and escaped objects (lines 138–144 of `docs/internal-spec/effect-summaries.md`: newly allocated, non-escaping locals are frame-owned). However, Rigor already settles on a more conservative rule ("strictly more conservative than 'escaped before the mutating call'"), so this paper adds nothing.

**P3 Seaton 2015 (TruffleRuby PhD thesis) — Rating: Medium**
One-line reason: The idea of "specializing on values" for Ruby metaprogramming (`send` with dynamic method names, etc.) is the runtime counterpart to Rigor resolving `send` and `define_method` on static literal arguments.

- Verified in the text: The abstract states that profile-driven specialization is extended to conditions beyond ordinary dataflow and control flow (dynamic method and variable names, debugger breakpoints, tracing). Chapter 5, "Optimising Metaprogramming in Dynamic Languages," centers on dispatch chains (§ 5.4).
- Landing spot in Rigor: Metaprogramming belongs in the plugin API (ADR-0 § 3, AGENTS.md "CLI-first; keep metaprogramming support in the plugin API"). Chapter 5's survey of what metaprogramming real Ruby code uses in inner loops can inform which patterns to prioritize in plugins or core. Specialization itself (which depends on runtime values) does not transfer.
- Note: #14 says typed ivar storage is explained "informally." This survey did not identify which chapter covers it; left in §5.

### 4.2 Theme B — Collection Element Types

**P4 Bolz, Diekmann, Tratt 2013 (storage strategies) — Rating: High**
One-line reason: Empirically tests on real programs the hypothesis that "homogeneous collections rarely become heterogeneous later, and if they do, it happens early." This is one of the few empirical grounds for deciding when Rigor should drop `Tuple` or `HashShape` to a generalized type (ADR-135's mutable-value floor).

- Verified in the text: Hypothesis H1 is that homogeneous collections holding only primitive elements rarely become heterogeneous later; H2 is that when heterogeneity occurs, it happens after adding only a small number of elements (§ 3). In § 5.6's evaluation, across collections using optimized storage strategies, fewer than 10% on average later became heterogeneous (and just over 15% for StringList), though some benchmarks such as Feedparser and orm were more than twice as high. Implemented in PyPy, it sped up real Python benchmarks by 18% (abstract).
- Landing spot in Rigor: [`docs/adr/135-mutable-value-floor.md`](../../adr/135-mutable-value-floor/) handles the mechanism common to 84 issues—where keeping value-precision answers on mutable objects (tuple slots, hash shape keys, etc.) turns missed mutations into wrong answers on valid programs—by leaning on positive proofs. ADR-4 Slice 5 promotes `[1, 2, 3]` to `Tuple[Constant[1], …]` and dispatches on `Array[1 | 2 | 3]` under projection.
- Potentially transferable insight: In real Python data, "elements stay homogeneous" holds roughly 90% of the time. Thus, discarding a precise `Tuple` on mutation and **falling back to `Array[E]` preserving the element-type union** loses little in most cases. Conversely, assuming "it should not become heterogeneous" and warning on `<<` to `Array[E]` with a non-`E` element would produce false positives on the remaining 10% (or over 20% in some benchmarks). ZRuby can make store violations on `Array[Integer]` fatal only when the user explicitly annotated it, not from inferred types (README § Types). That boundary aligns with Rigor's "do not use inferred types as fuel for false positives" stance.
- Non-transferable premise: The target is Python (PyPy); whether Ruby exhibits the same ratios is unmeasured. It also only measures homogeneity of primitive types (int, float, str), so retention of Rigor's `Constant` precision (literal values themselves) is a separate question.

### 4.3 Theme C — SSA, Value Numbering, and Dominance

**P6 Braun et al. 2013 (direct SSA construction from AST) — Rating: Medium**
One-line reason: Builds SSA in a single AST walk over an incomplete CFG using block sealing and trivial-phi removal. Useful as a reference when reorganizing Rigor's handling of loops and captured locals as "joins of local values."

- Verified in the text: Constructs SSA-based IR directly from AST or bytecode without prior analysis, maintaining SSA throughout construction. The result is minimal and pruned SSA in runtime comparable to Cytron et al. (abstract), requiring neither dominator trees nor iterated dominance frontiers (§ 1).
- Correspondence with Rigor: Rigor maintains immutable `Scope` snapshots per branch and joins them at merge points (ADR-1 § "Fact Stability and Mutation Effects"). Braun's procedure of "placing a tentative phi at an unsealed block (loop header) and finalizing once latches are filled" is another formulation of iterating a loop body to a fixed point. Trivial-phi removal (eliminating a phi when all inputs are the same value) has the same shape as Rigor's optimization of not creating a new union when a join matches one side's type.
- What is suggestive in ZRuby's usage is **applying the same algorithm to MemorySSA (heap state)** (`memory_ssa.zig`). It serves as a design precedent for attaching Rigor's invalidation of object-content facts (ADR-1 states that an unknown method call invalidates heap facts on potentially escaped targets; ADR-135 requires positive proof) to a heap-state token under the same join rules as locals. However, Rigor is an AST walker without SSA (neither `lib/` nor the binding specs mention SSA or dominators), so adopting this would be a major representation overhaul. Rated Medium as an architectural reference, not an implementation candidate.

**P5 Briggs, Cooper, Simpson 1997 (Value Numbering) — Rating: Low**
One-line reason: Value numbering is an optimization that merges equivalent expressions; the only part relevant to Rigor's typing is "remembering results of pure calls," which ADR-1's purity policy already covers.

- ZRuby #17 itself notes that "a dynamic `call` must not be merged unless its effects say it is pure." This is the same rule as Rigor's "Methods are treated as impure by default" (ADR-1 § "Fact Stability and Mutation Effects"). Sharing narrowing across two reads of the same expression (`if a.b; a.b.foo`) via expression equivalence classes is conceivable, but Rigor already handles that via purity-backed remembered values. Body unread (§5).

**P9 Cooper, Harvey, Kennedy (Simple, Fast Dominance) — Rating: Low**
One-line reason: An algorithm for building dominator trees, which Rigor does not use. In ZRuby it underpins guard aliasing (dominating guards narrow subsequent reads), whereas Rigor achieves the same effect through snapshot inheritance.

**P10 Alpern, Wegman, Zadeck 1988 — Rating: Low**
One-line reason: Only named as an alternative ZRuby did not take; no point of contact with Rigor.

### 4.4 Theme D — Register Allocation

**P7 Wimmer & Franz 2010 / P8 Wimmer & Mössenböck 2005 — Rating: Low**
One-line reason: Backend register allocation, unrelated to typing. Listed for completeness.

### 4.5 Implications from ZRuby's Own Design Rather Than Papers

ZRuby's own design decisions are closer to Rigor than the papers are. All of the following come from ZRuby's source and issues.

1. **Static errors only on "empty intersection."** `checkTypes` emits a static error only when `in ∩ declared = ⊥` (and `in ≠ ⊥`), deferring everything else to runtime (§2.2). This mirrors Rigor's trinary certainty (`yes` / `no` / `maybe`), reporting only `no` and never `maybe` (ADR-1 § "Trinary Certainty Is Not a Proof System Shortcut"). Even an optimizing compiler lands on the same line to avoid false static rejections.
2. **Overload selection by "all reachable," not position.** `ReturnTable.get` joins the return types of overlapping overloads only when they cover the argument's atoms, falling back to joining all overloads of the same arity otherwise. Including its rationale—"first match is unsound"—it independently reaches the same conclusion as [`docs/adr/140-overload-selection-by-reach.md`](../../adr/140-overload-selection-by-reach/) ("position must not decide"). Considering `coerce` and implicit conversion paths when coverage fails addresses the exact same problem as ADR-140's `1 + my_num` example (a `Numeric` subclass defining `coerce`).
3. **Block escape.** #15's observation that "a block passed to a method that only `yield`s does not outlive the call" is the same question as Rigor's `:non_escaping` / `:escaping` / `:unknown` classification in `lib/rigor/inference/closure_escape_analyzer.rb`, where Rigor treats `:unknown` conservatively like `:escaping`. ZRuby lacks this so far, causing entire functions containing `Array#each` to miss env promotion. Rigor's timing oracle (line 248 of `effect-summaries.md`: verifying in a real interpreter that the block does not run after the call) empirically backs up what ZRuby wants to rely on "trusted builtins annotations" for, so it could be useful in the reverse direction.
4. **#24's overload-flattening bug.** The note that collapsing `(Integer) -> String | (String) -> Integer` into `() -> Integer | String` loses information serves as a checklist item for how Rigor's `sig-gen` and display render overloads. Not checked here (§5).

### 4.6 Summary (Ranked by Rating)

| Rating | Paper | One-line reason | Relevant Rigor area |
| --- | --- | --- | --- |
| High | P4 Bolz et al. 2013 | Empirical evidence that heterogeneous transitions in homogeneous collections are rare and early | ADR-135, ADR-4 Slice 5 (`Tuple` / `HashShape` projection) |
| High | P1 Wöß et al. 2014 | Per-field monotonically generalizing location types and the construction-path (shape-path) axis | ADR-58, `scope_indexer/class_ivar_index.rb` |
| Medium | P6 Braun et al. 2013 | Join rules using sealing and trivial phis on an incomplete CFG; precedent for applying the same rules to heap state | ADR-1 § "Fact Stability…", ADR-135 |
| Medium | P3 Seaton 2015 | Empirical picture of Ruby metaprogramming and specialization on values | ADR-0 § 3 (plugin API) |
| Low | P2 Daloze et al. 2016 | VM concurrency safety; Rigor's ownership is already more conservative | `effect-summaries.md` frame-owned |
| Low | P5 Briggs et al. 1997 | Remembering pure calls is within ADR-1's purity policy | ADR-1 § "Purity policy" |
| Low | P9, P10 | Dominator trees and partitioning value numbering; unused in Rigor | None |
| Low | P7, P8 | Register allocation | None |

## 5. Unverified Items / Follow-up Candidates

- **P5 body unread.** Behind a Wiley paywall; did not search for a Rice author manuscript. Details of DVNT Figure 4 rely on ZRuby #17's description.
- **P9 publication year and venue.** The PDF on hand is Rice TR-06-33870 with no year listed. Often cited as Software: Practice and Experience (2001), but not found on Crossref and thus unverified.
- **Source of "Cooper/Harvey/Kennedy's fourth rewrite" (`cleanPass`) at lines 620 and 1358 of `src/frontend/function.zig`.** Appears to refer to a CFG "Clean" pass (folding redundant branches, removing empty blocks, coalescing blocks, hoisting branches), but ZRuby cites no source. Possibly refers to Clean in Cooper & Torczon's *Engineering a Compiler*, but unverified and omitted from the table.
- **Which chapter of P3 covers typed ivar storage.** #14 only writes that "the paper and a TruffleRuby blog post explain it informally." Confirmed from the table of contents: Ch. 5 (metaprogramming), Ch. 6 (debugging), Ch. 7 (safepoints), Ch. 8 (native extensions); did not pinpoint the object-model section.
- **Additional follow-up candidate** (not cited by ZRuby; cited in P2's abstract and intro): Self's maps ("SELF's maps [5]" in P2's body). Foundational to hidden classes, underlying P1 and P2. Bibliographic details unverified.
- **Measuring Bolz's H1 and H2 in Ruby.** Counting on Rigor's survey corpus how often array-literal-derived `Tuple`s are mutated and generalized, or how often `<<` widens element types, would test §4.2's implication on Ruby. Out of scope for this note.
- **Cross-checking ZRuby's `ReturnTable.get` and ADR-140 on the same inputs.** Comparing `Array#*` or `Integer#+` with a `coerce`-defining argument could serve as an external oracle for Rigor's pins (`spec/integration/overload_reach_pins_spec.rb`). Left as a candidate due to effort.
- Scanned only body URLs of the 73 PRs, without reading commit messages or review comments. Read all issue comments.

## 6. Sources

ZRuby (all retrieved 2026-12-16; repository read at `3ef3627cc4e4`):

- README: <https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/README.md>
- Issues: #13 <https://github.com/tenderlove/zruby/issues/13>, #14 <https://github.com/tenderlove/zruby/issues/14>, #15 <https://github.com/tenderlove/zruby/issues/15>, #16 <https://github.com/tenderlove/zruby/issues/16>, #17 <https://github.com/tenderlove/zruby/issues/17>, #22 <https://github.com/tenderlove/zruby/issues/22>, #24 <https://github.com/tenderlove/zruby/issues/24>, #25 <https://github.com/tenderlove/zruby/issues/25>, #26 <https://github.com/tenderlove/zruby/issues/26>
- Source (at `3ef3627cc4e4`): `src/frontend/type_lattice.zig`, `src/object.zig`, `src/shape.zig`, `src/frontend/memory_ssa.zig`, `src/frontend/heap_ssa.zig`, `src/frontend/dominators.zig`, `src/frontend/function.zig`, `src/frontend/scope.zig`, `src/backends/regalloc.zig`
- Bundled PDFs: `docs/pppj14-om.pdf`, `docs/2509136.2509531.pdf`, `docs/1772954.1772979.pdf`, `docs/p132-wimmer.pdf`

Primary paper records:

- P1 <https://doi.org/10.1145/2647508.2647517>
- P2 <https://doi.org/10.1145/2983990.2984001> (author manuscript <https://kar.kent.ac.uk/63818/>)
- P3 <https://chrisseaton.com/phd/specialising-ruby.pdf>, <https://chrisseaton.com/phd/>
- P4 <https://doi.org/10.1145/2509136.2509531> (HTML version <https://tratt.net/laurie/research/pubs/html/bolz_diekmann_tratt__storage_strategies_for_collections_in_dynamically_typed_languages/>)
- P5 <https://doi.org/10.1002/(SICI)1097-024X(199706)27:6%3C701::AID-SPE104%3E3.0.CO;2-0>
- P6 <https://doi.org/10.1007/978-3-642-37051-9_6> (PDF <https://c9x.me/compile/bib/braun13cc.pdf>)
- P7 <https://doi.org/10.1145/1772954.1772979>
- P8 <https://doi.org/10.1145/1064979.1064998>
- P9 <https://c9x.me/compile/bib/quickdom.pdf>
- P10 <https://doi.org/10.1145/73560.73561>
- Bibliographic verification: Crossref REST API <https://api.crossref.org/works/>

Non-paper:

- V8: <https://v8.dev/blog/react-cliff>, <https://v8.dev/blog/fast-properties>
