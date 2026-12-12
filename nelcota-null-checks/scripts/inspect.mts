import type {
  BinaryExpression,
  CallExpression,
  ElementAccessExpression,
  Node,
  PropertyAccessExpression,
  SourceFile,
} from "typescript/unstable/ast";
import type { Project, Type } from "typescript/unstable/sync";

type Compiler = {
  ast: typeof import("typescript/unstable/ast");
  TypeFlags: typeof import("typescript/unstable/sync").TypeFlags;
};
type Options = { strictNullChecks: boolean; noUncheckedIndexedAccess: boolean };
type Location = { line: number; column: number };
type Finding = Location & { rule: string; message: string; evidence: string };

const accessCodes = new Set([2531, 2532, 2533, 2721, 2722, 2723, 18047, 18048, 18049]);

export function inspectFile(
  source: SourceFile,
  project: Project,
  compiler: Compiler,
  options: Options,
) {
  const { ast, TypeFlags: F } = compiler;
  const K = ast.SyntaxKind;
  const { checker, program } = project;
  const findings: Finding[] = [];
  const unknown = new Map<number, Location>();
  const diagnostics = program
    .getSemanticDiagnostics(source.fileName)
    .filter((error) => accessCodes.has(error.code));
  const reported = new Set<number>();
  const conditions = new Set<Node>();

  function location(pos: number) {
    const { line, character } = source.getLineAndCharacterOfPosition(pos);
    return { line: line + 1, column: character + 1 };
  }

  function report(node: Node, rule: string, message: string, evidence: string) {
    findings.push({ ...location(node.getStart(source)), rule, message, evidence });
  }

  function unwrap(node: Node) {
    while (ast.isParenthesizedExpression(node)) node = node.expression;
    return node;
  }

  function parts(node: Node): readonly Type[] {
    const type = checker.getTypeAtLocation(node);
    const types = type?.isUnionType() ? type.getTypes() : type ? [type] : [];
    if (!types.length || types.some((t) => t.flags & (F.AnyOrUnknown | F.Instantiable))) {
      const start = node.getStart(source);
      unknown.set(start, location(start));
      return [];
    }
    return types.filter((t) => !(t.flags & F.Never));
  }

  function has(types: readonly Type[], flags: number) {
    return types.some((type) => type.flags & flags);
  }

  function falsy(types: readonly Type[]) {
    const examples = new Set<string>();
    for (const t of types) {
      if (t.flags & F.Number) examples.add("0 or NaN");
      if (t.isNumberLiteralType() && t.value === 0) examples.add("0");
      if (t.flags & F.String || (t.isStringLiteralType() && !t.value)) examples.add('""');
      if (t.flags & F.Boolean || (t.isBooleanLiteralType() && !t.value)) examples.add("false");
      if (t.flags & F.BigInt || (t.isBigIntLiteralType() && !t.value)) examples.add("0n");
    }
    return [...examples];
  }

  function builtIn(node: Node) {
    return checker.getSymbolAtLocation(node)?.declarations.some((handle) => {
      const declaration = handle.resolve();
      return declaration && program.isSourceFileDefaultLibrary(declaration.getSourceFile());
    });
  }

  function checkCoercion(call: CallExpression) {
    const callee = call.expression;
    const arg = call.arguments[0];
    if (
      ast.isPropertyAccessExpression(callee) &&
      callee.name.text === "filter" &&
      arg &&
      ast.isIdentifier(arg) &&
      arg.text === "Boolean" &&
      builtIn(arg)
    ) {
      const elementTypes = parts(callee.expression).flatMap((t) =>
        t.isTypeReference() && checker.isArrayType(t) ? checker.getTypeArguments(t) : [],
      );
      const values = falsy(elementTypes.flatMap((t) => (t.isUnionType() ? t.getTypes() : [t])));
      if (values.length)
        report(
          arg,
          "falsy-filter",
          "Check whether filtering should discard present falsy items.",
          values.join(", "),
        );
      return;
    }
    if (
      !arg ||
      !ast.isIdentifier(callee) ||
      !["Number", "Boolean", "isFinite", "isNaN"].includes(callee.text) ||
      !builtIn(callee)
    )
      return;
    const input = parts(arg);
    if (callee.text === "Boolean") {
      if (input.some((t) => t.flags & F.String || (t.isStringLiteralType() && !!t.value))) {
        report(
          call,
          "boolean-coercion",
          "Every nonempty string becomes true. Check the accepted tokens.",
          "string input",
        );
      }
    } else if (callee.text === "Number") {
      // A broad string may already have passed a grammar check the type system cannot see.
      if (
        input.some(
          (t) =>
            t.flags & (F.Nullable | F.BooleanLike) || (t.isStringLiteralType() && !t.value.trim()),
        )
      ) {
        report(
          call,
          "number-coercion",
          "Check for missing, blank or boolean input before converting.",
          "Number(null) and Number(' ') return 0",
        );
      }
    } else if (input.some((t) => !(t.flags & F.NumberLike))) {
      report(
        call,
        "global-coercion",
        "This global coerces its argument. Check whether a numeric type is required.",
        callee.text,
      );
    }
  }

  function checkCondition(node: Node) {
    const condition = unwrap(node);
    if (conditions.has(condition)) return;
    conditions.add(condition);
    if (ast.isPrefixUnaryExpression(condition) && condition.operator === K.ExclamationToken) {
      return checkCondition(condition.operand);
    }
    if (
      ast.isBinaryExpression(condition) &&
      [K.AmpersandAmpersandToken, K.BarBarToken].includes(condition.operatorToken.kind)
    ) {
      checkCondition(condition.left);
      checkCondition(condition.right);
      return;
    }
    const input = parts(condition);
    const values = falsy(input);
    if (has(input, F.Nullable) && values.length) {
      report(
        condition,
        "falsy-guard",
        "This condition treats missing and present falsy values alike.",
        values.join(", "),
      );
    }
  }

  function isRendered(node: Node) {
    let parent = node.parent;
    while (ast.isParenthesizedExpression(parent)) parent = parent.parent;
    return ast.isJsxExpression(parent) && !ast.isJsxAttribute(parent.parent);
  }

  function nullToken(node: Node) {
    if (node.kind === K.NullKeyword) return F.Null;
    if (
      ast.isIdentifier(node) &&
      node.text === "undefined" &&
      checker.getTypeAtLocation(node)?.flags === F.Undefined
    ) {
      return F.Undefined;
    }
    return 0;
  }

  // Without checked indexing, an array or dictionary can promise values for missing keys.
  function uncheckedLookup(node: Node) {
    if (options.noUncheckedIndexedAccess && options.strictNullChecks) return false;
    if (!ast.isElementAccessExpression(node) && !ast.isPropertyAccessExpression(node)) return false;
    const key = ast.isPropertyAccessExpression(node) ? node.name.text : undefined;
    const keys = ast.isElementAccessExpression(node) ? parts(node.argumentExpression) : [];
    return parts(node.expression).some((container) => {
      if (key !== undefined && checker.getPropertyOfType(container, key)) return false;
      const signatures = checker.getIndexInfosOfType(container);
      if (key !== undefined) return signatures.some((index) => index.keyType.flags & F.String);
      return keys.some((k) => {
        if (k.isLiteralType() && checker.getPropertyOfType(container, String(k.value)))
          return false;
        return signatures.some(
          (index) =>
            (index.keyType.flags & F.String && k.flags & (F.StringLike | F.NumberLike)) ||
            (index.keyType.flags & F.Number && k.flags & F.NumberLike),
        );
      });
    });
  }

  function canSimplify(node: Node) {
    if (!options.strictNullChecks || !ast.isIdentifier(node)) return false;
    if (options.noUncheckedIndexedAccess) return true;
    const declaration = checker.getSymbolAtLocation(node)?.declarations[0]?.resolve();
    if (!declaration || !ast.isVariableDeclaration(declaration) || !declaration.initializer)
      return true;
    return !uncheckedLookup(unwrap(declaration.initializer));
  }

  function checkBinary(node: BinaryExpression) {
    const op = node.operatorToken.kind;
    const left = unwrap(node.left);
    const right = unwrap(node.right);

    if (op === K.AmpersandAmpersandToken && isRendered(node)) {
      const values = falsy(parts(left)).filter((value) => value.startsWith("0"));
      if (values.length)
        report(
          left,
          "jsx-number",
          "A numeric left operand can render as a child. Use an explicit visibility condition.",
          values.join(", "),
        );
    }

    if (op === K.BarBarToken || op === K.BarBarEqualsToken) {
      if (conditions.has(node)) return;
      if (ast.isBinaryExpression(left) && left.operatorToken.kind === K.AmpersandToken) return;
      const input = parts(left);
      const values = falsy(input);
      if (!values.length) return;
      if (
        values.length === 1 &&
        values[0] === '""' &&
        ast.isStringLiteral(right) &&
        right.text === ""
      )
        return;
      if (values.length === 1 && values[0] === "false") {
        if (right.kind === K.FalseKeyword) return;
        if (
          !has(input, F.Nullable) &&
          right.kind !== K.TrueKeyword &&
          has(parts(right), F.BooleanLike)
        )
          return;
      }
      report(
        left,
        "falsy-fallback",
        "Check whether the fallback should replace these present values.",
        values.join(", "),
      );
    }

    if (op === K.QuestionQuestionToken || op === K.QuestionQuestionEqualsToken) {
      const input = parts(left);
      if (has(input, F.Null) && right.kind !== K.NullKeyword) {
        report(
          left,
          "null-fallback",
          "Does null clear the field? The fallback also replaces null.",
          "null",
        );
      } else if (input.length && !has(input, F.Nullable | F.Void) && canSimplify(left)) {
        report(
          left,
          "redundant-fallback",
          "The inferred type excludes both null and undefined. Verify runtime inputs.",
          "non-nullable identifier",
        );
      }
    }

    if (ast.isEqualityOperator(op)) {
      const leftToken = nullToken(left);
      const token = leftToken || nullToken(right);
      if (!token) return;

      const target = leftToken ? right : left;
      if (!canSimplify(target)) return;
      const input = parts(target);
      const mask =
        op === K.EqualsEqualsToken || op === K.ExclamationEqualsToken ? F.Nullable : token;
      if (input.length && !has(input, mask | F.Void)) {
        const excluded = mask === F.Nullable ? "nullish" : token === F.Null ? "null" : "undefined";
        report(
          target,
          "redundant-guard",
          "The inferred type excludes the tested value. Verify the earlier guard or type.",
          excluded,
        );
      }
    }
  }

  function checkAccess(node: CallExpression | PropertyAccessExpression | ElementAccessExpression) {
    const receiver = node.expression;
    const start = receiver.getStart(source);
    const value = unwrap(receiver);

    if (node.questionDotToken) {
      if (canSimplify(value)) {
        const input = parts(value);
        if (input.length && !has(input, F.Nullable | F.Void)) {
          report(
            value,
            "redundant-optional",
            "Check whether the receiver can actually be missing here.",
            "non-nullable identifier",
          );
        }
      }
      return;
    }

    if (reported.has(start)) return;
    if (uncheckedLookup(value)) {
      report(
        value,
        "unchecked-index",
        "A missing entry can leave this access without a value.",
        "unchecked index signature",
      );
      return;
    }

    // An unbroken chain can carry undefined from an earlier ?. without ever dereferencing it.
    // Use compiler diagnostics there. Elsewhere also cover JS without checkJs.
    if (node.flags & ast.NodeFlags.OptionalChain) return;
    if (has(parts(receiver), F.Nullable | F.Void)) {
      report(
        receiver,
        "unsafe-access",
        "The receiver may be missing when read or called.",
        "nullable receiver",
      );
      reported.add(start);
    }
  }

  function visit(node: Node) {
    if (ast.isCallExpression(node)) checkCoercion(node);
    if (
      ast.isCallExpression(node) ||
      ast.isPropertyAccessExpression(node) ||
      ast.isElementAccessExpression(node)
    )
      checkAccess(node);
    if (ast.isBinaryExpression(node)) checkBinary(node);

    if (ast.isPrefixUnaryExpression(node) && node.operator === K.ExclamationToken)
      checkCondition(node);
    if (ast.isIfStatement(node) || ast.isWhileStatement(node) || ast.isDoStatement(node))
      checkCondition(node.expression);
    if (ast.isConditionalExpression(node) || ast.isForStatement(node)) {
      if (node.condition) checkCondition(node.condition);
    }

    if (ast.isNonNullExpression(node) || ast.isAssertionExpression(node)) {
      const input = parts(node.expression);
      if (ast.isNonNullExpression(node)) {
        if (has(input, F.Nullable))
          report(
            node,
            "non-null-assertion",
            "Verify the invariant or handle absence before use.",
            "nullable input to !",
          );
        else if (uncheckedLookup(unwrap(node.expression))) {
          report(
            node,
            "unchecked-index",
            "Verify the entry exists before asserting its value.",
            "unchecked index signature",
          );
        } else if (input.length && canSimplify(node.expression) && !has(input, F.Void)) {
          report(
            node,
            "redundant-assertion",
            "The identifier is already narrowed at this use.",
            "non-nullable input to !",
          );
        }
      } else {
        const output = parts(node);
        if (
          output.length &&
          input.some((t) => t.flags & F.Nullable && !has(output, t.flags & F.Nullable))
        ) {
          report(
            node,
            "nullable-cast",
            "This assertion discards a possible missing value without checking it.",
            "narrower nullability",
          );
        } else if (
          !input.length &&
          output.length &&
          !has(output, F.Nullable | F.Void) &&
          checker.getTypeAtLocation(node.expression)?.flags === F.Unknown
        ) {
          report(
            node,
            "unknown-cast",
            "Check where the unknown input is validated before trusting this assertion.",
            "unknown input",
          );
        }
      }
    }

    node.forEachChild(visit);
  }

  for (const diagnostic of diagnostics) {
    findings.push({
      ...location(diagnostic.pos),
      rule: "unsafe-access",
      message: diagnostic.text,
      evidence: `TS${diagnostic.code}`,
    });
    reported.add(diagnostic.pos);
  }

  visit(source);
  findings.sort((a, b) => a.line - b.line || a.column - b.column);

  return { findings, unknownTypes: [...unknown.values()] };
}
