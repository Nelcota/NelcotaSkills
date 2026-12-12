import type { Node, SourceFile } from "typescript/unstable/ast";
import type { Project, Type } from "typescript/unstable/sync";

const advice = {
  "async-executor":
    "The Promise constructor ignores the executor's returned promise. Check rejection and settlement.",
  "async-predicate": "A Promise is truthy. Resolve the predicate before using its boolean result.",
  "async-for-each":
    "forEach discards callback results. Check completion, ordering and failure propagation.",
  "promise-condition":
    "The condition checks a promise object. Verify that it should test the resolved value.",
  "await-in-join":
    "An inner await delays the join. Check dependencies, dispatch order and early rejections.",
  "await-array": "Awaiting an array does not await its elements. Check how the results are joined.",
  "discarded-array":
    "This array of promises is discarded. Identify who waits for each item and handles failures.",
  "floating-promise":
    "The returned promise is discarded. Check rejection handling and who owns completion.",
  "void-promise":
    "Explicit void discards the promise. Verify internal error handling and lifetime.",
};

type Rule = keyof typeof advice;
type Location = { line: number; column: number };
type Finding = Location & { rule: Rule; message: string };
type Compiler = Pick<typeof import("typescript/unstable/sync"), "SignatureKind" | "TypeFlags"> & {
  ast: typeof import("typescript/unstable/ast");
};

export function inspect(
  source: SourceFile,
  { checker, program }: Project,
  { ast, SignatureKind, TypeFlags }: Compiler,
) {
  const findings: Finding[] = [];
  const unknown = new Map<number, Location>();
  const predicates = new Set([
    "filter",
    "some",
    "every",
    "find",
    "findIndex",
    "findLast",
    "findLastIndex",
  ]);

  function location(node: Node) {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return { line: line + 1, column: character + 1 };
  }

  function report(node: Node, rule: Rule) {
    findings.push({ ...location(node), rule, message: advice[rule] });
  }

  function known(type: Type | undefined, node: Node): type is Type {
    if (type && !(type.flags & (TypeFlags.Any | TypeFlags.Unknown))) return true;
    unknown.set(node.pos, location(node));
    return false;
  }

  function unwrap(node: Node) {
    while (
      ast.isParenthesizedExpression(node) ||
      ast.isNonNullExpression(node) ||
      ast.isAssertionExpression(node) ||
      ast.isSatisfiesExpression(node)
    )
      node = node.expression;
    return node;
  }

  function promise(type: Type): boolean {
    if (type.isUnionType()) return type.getTypes().some(promise);
    const then = checker.getPropertyOfType(type, "then");
    const method = then && checker.getTypeOfSymbol(then);
    return !!method && checker.getSignaturesOfType(method, SignatureKind.Call).length > 0;
  }

  function array(type: Type): boolean {
    if (type.isUnionType()) return type.getTypes().every(array);
    return checker.isArrayType(type) || checker.isTupleType(type);
  }

  function promiseArray(type: Type): boolean {
    if (type.isUnionType()) return type.getTypes().some(promiseArray);
    return type.isTypeReference() && array(type) && checker.getTypeArguments(type).some(promise);
  }

  // A contextual () => void can hide an async implementation. Only follow immutable local bindings.
  function callbackValue(node: Node) {
    const value = unwrap(node);
    if (!ast.isIdentifier(value)) return value;
    const declaration = checker.getSymbolAtLocation(value)?.valueDeclaration?.resolve();
    if (
      !declaration ||
      declaration.getSourceFile() !== source ||
      !ast.isVariableDeclaration(declaration) ||
      !ast.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ast.NodeFlags.Const) ||
      !declaration.initializer
    )
      return value;

    const initializer = unwrap(declaration.initializer);
    return ast.isArrowFunction(initializer) || ast.isFunctionExpression(initializer)
      ? initializer
      : value;
  }

  function asyncCallback(node: Node) {
    const type = checker.getTypeAtLocation(callbackValue(node));
    if (!known(type, node)) return false;

    const signatures = checker.getSignaturesOfType(type, SignatureKind.Call);
    // An overloaded callback may select a synchronous overload at this site.
    return (
      signatures.length > 0 &&
      signatures.every((signature) => {
        const result = checker.getReturnTypeOfSignature(signature);
        return known(result, node) && promise(result);
      })
    );
  }

  function builtIn(type: Type | undefined, names: readonly string[]) {
    const symbol = type?.getSymbol();
    return (
      symbol &&
      names.includes(symbol.name) &&
      symbol.declarations.some((handle) => {
        const declaration = handle.resolve();
        return declaration && program.isSourceFileDefaultLibrary(declaration.getSourceFile());
      })
    );
  }

  function methodName(node: Node) {
    if (ast.isPropertyAccessExpression(node)) return node.name.text;
    if (
      ast.isElementAccessExpression(node) &&
      ast.isStringLiteralLikeNode(node.argumentExpression)
    ) {
      return node.argumentExpression.text;
    }
  }

  function checkMethod(node: Node) {
    if (!ast.isCallExpression(node) || !node.arguments[0]) return;
    const access = node.expression;
    if (!ast.isPropertyAccessExpression(access) && !ast.isElementAccessExpression(access)) return;
    const method = methodName(access);
    if (!method) return;

    const receiver = access.expression;
    const argument = unwrap(node.arguments[0]);
    if (
      ast.isArrayLiteralExpression(argument) &&
      ["all", "allSettled", "any", "race"].includes(method) &&
      builtIn(checker.getTypeAtLocation(receiver), ["PromiseConstructor"])
    ) {
      const inner = argument.elements.map(unwrap).find(ast.isAwaitExpression);
      if (inner) report(inner, "await-in-join");
    }

    if (method !== "forEach" && !predicates.has(method)) return;
    const receiverType = checker.getTypeAtLocation(receiver);
    const type =
      access.questionDotToken && receiverType
        ? checker.getNonNullableType(receiverType)
        : receiverType;
    if (!known(type, receiver)) return;
    const collection =
      method === "forEach" && builtIn(type, ["Map", "ReadonlyMap", "Set", "ReadonlySet"]);
    if ((collection || array(type)) && asyncCallback(argument)) {
      report(argument, method === "forEach" ? "async-for-each" : "async-predicate");
    }
  }

  function hasEscapingThrow(node: Node): boolean {
    if (ast.isThrowStatement(node)) return true;
    if (ast.isFunctionLikeDeclaration(node) || ast.isClassLikeDeclaration(node)) return false;
    if (ast.isTryStatement(node) && node.catchClause) {
      return (
        hasEscapingThrow(node.catchClause) ||
        (!!node.finallyBlock && hasEscapingThrow(node.finallyBlock))
      );
    }
    return !!node.forEachChild((child) => hasEscapingThrow(child) || undefined);
  }

  function synchronousHandler(node: Node, allowMissing = false) {
    const handler = callbackValue(node);
    const type = checker.getTypeAtLocation(handler);
    if (!known(type, node)) return false;
    if (allowMissing && type.flags & (TypeFlags.Null | TypeFlags.Undefined)) return true;
    if (
      (ast.isFunctionExpression(handler) || ast.isArrowFunction(handler)) &&
      hasEscapingThrow(handler.body)
    )
      return false;

    const signatures = checker.getSignaturesOfType(type, SignatureKind.Call);
    return (
      signatures.length > 0 &&
      signatures.every((signature) => {
        const result = checker.getReturnTypeOfSignature(signature);
        return known(result, node) && !(result.flags & TypeFlags.Never) && !promise(result);
      })
    );
  }

  function testRegistration(node: Node) {
    if (!ast.isCallExpression(node) || !ast.isIdentifier(node.expression)) return false;
    const declaration = checker.getSymbolAtLocation(node.expression)?.declarations[0]?.resolve();
    if (!declaration) return false;
    const parent = ast.isImportSpecifier(declaration)
      ? declaration.parent.parent.parent
      : declaration.parent;
    if (
      !ast.isImportDeclaration(parent) ||
      !ast.isStringLiteral(parent.moduleSpecifier) ||
      parent.moduleSpecifier.text !== "node:test"
    )
      return false;
    if (ast.isImportClause(declaration)) return true;
    return (
      ast.isImportSpecifier(declaration) &&
      ["test", "it", "describe", "suite", "default"].includes(
        (declaration.propertyName ?? declaration.name).text,
      )
    );
  }

  // Follow only expressions that pass a value through. Stop at consumers such as await or return.
  function usage(node: Node) {
    const { SyntaxKind } = ast;
    for (let parent = node.parent; parent; node = parent, parent = parent.parent) {
      if (
        ast.isParenthesizedExpression(parent) ||
        ast.isNonNullExpression(parent) ||
        ast.isAssertionExpression(parent) ||
        ast.isSatisfiesExpression(parent)
      )
        continue;

      if (ast.isConditionalExpression(parent)) {
        if (parent.condition === node) return "condition";
        continue;
      }

      if (ast.isBinaryExpression(parent)) {
        const operator = parent.operatorToken.kind;
        if (
          operator === SyntaxKind.AmpersandAmpersandToken ||
          operator === SyntaxKind.BarBarToken
        ) {
          if (parent.left === node) return "condition";
          continue;
        }
        if (operator === SyntaxKind.QuestionQuestionToken) continue;
        if (operator === SyntaxKind.CommaToken) {
          if (parent.left === node) return "discard";
          continue;
        }
      }

      if (
        (ast.isPrefixUnaryExpression(parent) && parent.operator === SyntaxKind.ExclamationToken) ||
        ((ast.isIfStatement(parent) || ast.isWhileStatement(parent) || ast.isDoStatement(parent)) &&
          parent.expression === node) ||
        (ast.isForStatement(parent) && parent.condition === node)
      )
        return "condition";
      if (ast.isVoidExpression(parent)) return "void";
      if (ast.isExpressionStatement(parent))
        return ast.isSourceFile(parent.parent) ? "top-level" : "discard";
      return;
    }
  }

  function checkUsage(node: Node) {
    const produced =
      ast.isCallExpression(node) || ast.isNewExpression(node) || ast.isArrayLiteralExpression(node);
    if (
      !produced &&
      !ast.isIdentifier(node) &&
      !ast.isPropertyAccessExpression(node) &&
      !ast.isElementAccessExpression(node)
    )
      return;

    const use = usage(node);
    if (!use || (!produced && use !== "condition")) return;
    const type = checker.getTypeAtLocation(node);
    if (!known(type, node)) return;

    if (use === "condition") {
      if (type.isUnionType() ? type.getTypes().every(promise) : promise(type))
        report(node, "promise-condition");
      return;
    }

    if (promiseArray(type)) return report(node, "discarded-array");
    if (!promise(type)) return;
    if (use === "top-level" && testRegistration(node)) return;

    if (
      ast.isCallExpression(node) &&
      (ast.isPropertyAccessExpression(node.expression) ||
        ast.isElementAccessExpression(node.expression))
    ) {
      const method = methodName(node.expression);
      const handler =
        method === "catch" ? node.arguments[0] : method === "then" ? node.arguments[1] : undefined;
      if (handler && synchronousHandler(handler)) {
        const receiver = checker.getTypeAtLocation(node.expression.expression);
        const success = method === "then" && node.arguments[0];
        if (receiver && promise(receiver) && (!success || synchronousHandler(success, true)))
          return;
      }
    }

    report(node, use === "void" ? "void-promise" : "floating-promise");
  }

  function visit(node: Node) {
    if (ast.isAwaitExpression(node)) {
      const type = checker.getTypeAtLocation(node.expression);
      if (known(type, node.expression) && promiseArray(type)) report(node, "await-array");
    }

    if (
      ast.isNewExpression(node) &&
      node.arguments?.[0] &&
      builtIn(checker.getTypeAtLocation(node.expression), ["PromiseConstructor"]) &&
      asyncCallback(node.arguments[0])
    ) {
      report(node.arguments[0], "async-executor");
    } else {
      checkMethod(node);
      checkUsage(node);
    }

    node.forEachChild(visit);
  }

  visit(source);
  return { findings, unknownTypes: [...unknown.values()] };
}
