# Requirement-level coverage

Use this mode when a user asks for an ASVS assessment, a specific level, or a release review that needs individual control evidence. The [area matrix](coverage.md) remains useful for finding relevant flows and for focused reviews. One decision about an area cannot establish the result of each requirement inside it.

## Agree on the target

Use the requested level or the project's documented target. If neither exists, explain the proposed scope before treating it as a release criterion. Never silently lower the target to clear gaps. The bundled index uses [OWASP ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/).

| Target | Minimum-level entries added | Decisions including lower levels |
| --- | ---: | ---: |
| L1 | 70 | 70 |
| L2 | 183 | 253 |
| L3 | 92 | 345 |

## Review the actual requirement

1. Generate a separate record for each scope and revision. The example uses L2 with Node.js 26 in the installed skill folder. Choose an unused private output path.
2. Look up the exact requirement in the [versioned standard](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en) or a trusted local copy. For offline work, obtain the [official English flat JSON](https://github.com/OWASP/ASVS/releases/download/v5.0.0_release/OWASP_Application_Security_Verification_Standard_5.0.0_en.flat.json) in advance. Match the template ID `v5.0.0-6.4.3` to `req_id` of `V6.4.3` and consult `req_description`. The bundled index contains IDs and minimum levels only. If the text is unavailable, leave the decision unverified.
3. Set `scope` to the operation, actors and environment. Set `revision` to the reviewed snapshot. For each `area` ID, record the control, evidence location, test outcome and limits in `evidence`. Use redacted descriptions. Link unresolved finding IDs in `findings`. Keep the actual evidence private.
4. Validate against the same explicitly selected level. Keep the summary and the underlying record together. Revisit decisions after code, infrastructure or policy changes.

```sh
node scripts/coverage.mts --asvs 2 --template > review-l2.json
node scripts/coverage.mts --asvs 2 review-l2.json
```

Use the [coverage statuses](coverage.md#optional-local-coverage-check). A requirement may be reviewed with an open finding. Missing evidence or an untested relevant path remains unverified. Use `not-applicable` only with evidence that the feature is absent or the requirement's condition does not hold. An agreement to skip a relevant component is `out-of-scope` and leaves the selected level incomplete.

For example, a passing sign-in test provides no evidence that recovery preserves MFA. For the recovery requirement, identify who verifies the account holder, what happens when a factor is missing, and which local check or approved assessment demonstrates the result. Keep the decision unverified if the identity provider configuration is unavailable.

## Interpret the result

- Exit 0 indicates a structurally complete record with no reported open findings. A human reviewer still needs to judge evidence quality, applicability and release risk.
- Exit 1 indicates open findings, a blank or invalid revision, missing decisions, unsupported exclusions, missing evidence or a partially reviewed level. Inspect both `incomplete` and `openFindings`.
- Exit 2 indicates malformed input, a mismatched profile, a failed expected revision check or a damaged index. Restore the matching index from the skill distribution if needed.

A standalone legacy record without a revision remains incomplete. Verify the original snapshot and migrate a copy first. For releases, validate against the candidate identifier from the trusted release process with [`--expect-revision`](coverage.md#optional-local-coverage-check).

For [comparisons across revisions](coverage.md#compare-two-revisions), select the same level for both records. The helper reads local records only. It does not certify ASVS compliance, inspect deployed protections or turn a review decision into an approval.

## Index attribution

The [index](asvs-5.0.0.csv) is derived from the OWASP Foundation's [ASVS 5.0.0 release](https://github.com/OWASP/ASVS/releases/tag/v5.0.0_release). Only requirement identifiers and minimum levels were retained from the English flat JSON, with identifiers normalized to the versioned form. The index is distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
