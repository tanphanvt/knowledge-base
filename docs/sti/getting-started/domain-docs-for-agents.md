---
sidebar_position: 4
sidebar_label: Domain docs before code
---

# Read domain documents before code

## When to use this

Use this page when a person or an agent starts work in an unfamiliar area, names a domain concept, or plans a new module. Read the domain documents before exploring implementation details.

## Before you start

Find the project's glossary file and its decision records folder. The glossary defines the team's terms. Decision records explain choices that still apply. Use the document index, if one exists, to find the current sources. A missing document is not proof that a term or decision does not exist; continue with the sources that are available.

For background on this knowledge base, see [About STI](./about-sti.md). For an example of a recorded architecture choice, see [the modular monolith decision](./modular-monolith-decision.md).

## Steps

1. Read the glossary first. Note each term that relates to the task, its definition, and any synonyms the team avoids. Do not invent a replacement term because it sounds clearer.
2. Read the decision records that apply to the area. Use their index to identify relevant records. Record any constraint, rejected option, or trade-off that affects the change.
3. Only then explore the code. Compare its names and behavior with the glossary and applicable decisions. Use the project's vocabulary in module names, interfaces, issue descriptions, and tests. For module boundaries, see [module boundaries](../conventions/module-boundaries.md).
4. Before writing, resolve conflicts and ambiguous terms. If code and a domain document disagree, state the disagreement and its effect. Do not silently treat either source as correct. Ask the responsible team to confirm the intended rule, or record the unresolved question and stop work that depends on it.
5. Write the change and its tests with the confirmed terms. Check that names describe domain concepts, not just implementation details.

## Verify

Before writing a new module, run this checklist:

- Have I read the glossary and found the terms for this area?
- Have I read the decision records that apply?
- Do the code and documents use the same terms and describe the same behavior?
- If they disagree, have I reported the conflict instead of choosing silently?
- Does each ambiguous term have one clear meaning for this module?
- Do the proposed module, interface, and test names use the project's vocabulary?

Proceed when the terms and constraints are clear. If an unresolved conflict changes the design, ask for a decision first.

## Notes and gotchas

Code-first exploration can make implementation names feel like the domain's natural language. This reverses the evidence: code shows one implementation, while the glossary and decisions explain the concepts and rules the team intends to preserve. Starting with code can therefore produce new names that conflict with established terms, tests that encode the wrong concept, or a module boundary based on current structure rather than domain responsibility.

Treat an unfamiliar or overloaded term as a signal to investigate. Check its glossary definition, its use in related decision records, and the behavior that surrounds it. A term is ambiguous when it has multiple plausible meanings, when different modules use it differently, or when a decision uses it without defining its scope. Write down the competing meanings and the impact of each. Ask the domain owner or team to choose; then update the shared vocabulary or decision record through the team's normal process. Do not resolve ambiguity by adding another synonym to code.

A mismatch can reveal stale documentation, a code defect, or an intentional change that the documents do not record. Report the evidence and likely impact. Do not repair the conflict by silently copying the current implementation or by assuming that a document is authoritative.

## Source

Rewritten and translated from the source project's domain-document guidance. The page uses generic descriptions so any team can apply it.
