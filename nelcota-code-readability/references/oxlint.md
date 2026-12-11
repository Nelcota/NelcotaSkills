# Enforce readability with Oxlint

The configuration and plugin below were last verified by hand with Oxlint 1.97.0, Oxfmt 0.82.0, and `@stylistic/eslint-plugin` 6.1.0. `tests/code-readability.test.mts` covers the plugin rule with a hand-built AST on every run. When `oxlint` is installed or `OXLINT_BIN` points to its `bin/oxlint` script, it also runs the configuration below through Oxlint on a fixture and on the auth form example. When `oxfmt` is installed or `OXFMT_BIN` points to its `bin/oxfmt` script, it checks that every `After` example is Oxfmt output. It skips those tests otherwise. The repository installs neither tool, so CI runs only the AST test: rerun the other tests with `OXLINT_BIN` and `OXFMT_BIN` before updating these versions. Use the target project's Oxlint version and merge the example into its existing configuration. Check its local plugins and effective overrides first. Reuse rules already providing the requested behavior. Preserve existing plugins, overrides, and lint scripts, including type-aware checks. Scope rules to the JSX or TypeScript files that use the convention. Apply the formatter first when checking candidate boundaries.

## JSX sibling groups

Copy [the local plugin](../assets/oxlint-jsx-spacing.mjs) to `lint/oxlint-jsx-spacing.mjs` in the directory that contains the Oxlint configuration file, so it matches the `jsPlugins` path below. Oxlint resolves that path relative to the configuration file. Append the plugin and rule to the existing configuration. The example uses the component names from the [auth form](examples.md#nested-auth-form-with-custom-components).

```json
{
  "jsPlugins": ["./lint/oxlint-jsx-spacing.mjs"],
  "rules": {
    "nelcota-readability/jsx-group-spacing": [
      "error",
      {
        "AuthStack": ["div", "AuthForm"],
        "AuthForm": ["$conditional", "AuthButton"]
      }
    ]
  }
}
```

Each key names a parent element by its exact tag name, including member names such as `form.Field`. Fragments cannot be parents. Its array lists direct children that start a new group after another element, fragment, or conditional JSX child. Use `$fragment` for `<>…</>`. Use `$conditional` for `&&`, `||`, or `??` expressions whose right side renders JSX, and for ternaries with a branch that renders JSX. Nested conditions count, such as `a ? (b ? <X /> : null) : null`. Parentheses and `as`, `satisfies`, or `!` around the condition or its JSX do not change the match. Configure it only in parents where those expressions represent separate groups. Headings, descriptions, labels, and inputs can stay together by leaving them out of the arrays.

The rule fixes a single line break between configured siblings by inserting a blank line. It skips the first child, same-line siblings, and boundaries with comments, prose, or other expressions such as `map` calls. The configuration leaves container edges and render callbacks to Oxfmt.

## Statement boundaries

If the project also wants to enforce a blank line before multiline returns, reuse its existing `@stylistic/padding-line-between-statements` rule when applicable. If the project has no matching rule, register `@stylistic/eslint-plugin` in `jsPlugins`, adding the development dependency only if it is missing. For example, add this rule to the relevant override.

```json
{
  "@stylistic/padding-line-between-statements": [
    "error",
    { "blankLine": "always", "prev": "*", "next": "multiline-return" }
  ]
}
```

Add entries to an existing statement rule without dropping its options. When multiple options match, the last match takes precedence. The JSX rule covers different boundaries from `@stylistic/padded-blocks` and statement padding. Keep their settings aligned with the project style. Distinctions that depend on meaning, such as related hooks and calculations, belong in readability review. A general JSX newline rule would also split siblings that form one group.

Check one correctly grouped example, including siblings that should stay together, and one missing blank line that should produce a diagnostic. Apply the scoped fix, run the project's formatter, and confirm that another lint pass has no findings from the new rule. If the formatter removes the fix, leave that spacing to the formatter. If the target Oxlint version lacks JS plugin support, report the verified capability and leave its working lint configuration in place.
