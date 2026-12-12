# Security review decisions

## Handoff

Give the reader the decision and its limits. Use this structure when a broad review needs a durable record. Omit empty sections where appropriate.

1. **Scope.** Identify the revision, operations, actors, environments and exclusions. Describe any sampling.
2. **Findings.** Assign a stable ID to each root cause. Record the affected decision, evidence location, impact, prerequisites, confidence and proposed fix. Link repeated observations to the same ID.
3. **Verification.** Separate source inspection, local test results and deployment evidence. Record the before and after outcome for corrected findings. Keep a finding open until the relevant behavior has been retested.
4. **Residual risk.** Explain why any material unknown matters and what evidence would resolve it. Include the next verification step for each gap.

For repeat reviews, [reconcile findings across revisions](change-review.md#reconcile-findings-across-revisions). Preserve the original review. [Compare the records](coverage.md#compare-two-revisions) and explain any lost coverage, changed exclusions or missing IDs in the handoff.

## Classify the evidence

| Evidence | How to report it |
| --- | --- |
| A reachable path contradicts a documented rule, or a representative local test demonstrates the violation | Report a confirmed finding. State whether the evidence comes from source, execution, or both. |
| A relevant control is outside the available code or depends on unknown configuration | Name the missing evidence, who or what can supply it, and the decision it affects. Leave severity open until the impact is supported. |
| A verified control enforces the rule earlier in the same path | Record the control if useful. Avoid duplicate findings for handlers protected by it. |
| A change would add defense in depth while the current rule holds | Label it an optional improvement and explain the residual risk it addresses. |

Read the actual route registration, serializers, and runtime configuration available in scope. A policy helper's existence alone says little about whether this operation uses it. A test that passes after removing the relevant behavior may be exercising the wrong boundary.

## Prioritize and decide

Use the project's severity policy when available. Otherwise describe the likely consequence, affected population, access prerequisites, frequency, and reversibility. Consider [likelihood and impact](https://community.owasp.org/OWASP_Risk_Rating_Methodology) together. Keep confidence in the evidence separate from the magnitude of harm.

- **Block pending a fix** when the change demonstrably permits unauthorized access, disclosure, or a protected state change. Describe the specific condition for reconsideration.
- **Request verification** when a material control cannot be established. Identify the narrowest test or configuration evidence that would resolve the uncertainty.
- **No blocker found in scope** when the reviewed paths satisfy the stated policy. List the checks actually run and their limits.

Distinguish introduced behavior from pre-existing issues. Group several symptoms under one cause when one change resolves them. A recommendation in a report does not authorize a remote approval, merge, or deployment.

## Worked review notes

**Confirmed regression in a synthetic preview service.** The PR changed the preview cache. The editor-first test now returns a draft title to a viewer of the same workspace. The policy restricts drafts to editors. Any viewer who receives a reused editor response can see unpublished content. Block until the response is projected for the current audience and both request orders pass with a verified cache hit for repeated reads.

**Missing evidence for a rename.** The handler checks the editor role and passes a workspace ID to the repository. The database adapter is unavailable. Verify that the update constrains both identifiers under the application's database role. Until then, cross-workspace enforcement is unverified.

**Verified control.** The route uses a shared policy before the handler runs. The local integration test exercises that registration, denies a viewer without writing, and lets an editor update one title. There is no need to duplicate the same check inside this handler.
