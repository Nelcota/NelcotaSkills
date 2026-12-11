function tagName(node) {
  if (node.type === "JSXIdentifier") return node.name;
  if (node.type === "JSXMemberExpression") {
    return `${tagName(node.object)}.${tagName(node.property)}`;
  }
}

const wrappers = new Set([
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
]);

// Skips parentheses and type-only wrappers, such as `(<X /> as Y)` or `value!`.
function unwrap(node) {
  return wrappers.has(node.type) ? unwrap(node.expression) : node;
}

// Follows nested conditions, such as `a ? (b ? <X /> : null) : null` or `a && (b ? <X /> : null)`.
function rendersJsx(node) {
  node = unwrap(node);
  if (node.type === "LogicalExpression") return rendersJsx(node.right);
  if (node.type === "ConditionalExpression") {
    return rendersJsx(node.consequent) || rendersJsx(node.alternate);
  }

  return node.type === "JSXElement" || node.type === "JSXFragment";
}

function childName(node) {
  if (node.type === "JSXElement") return tagName(node.openingElement.name);
  if (node.type === "JSXFragment") return "$fragment";
  if (node.type !== "JSXExpressionContainer") return;

  const expression = unwrap(node.expression);
  const conditional =
    expression.type === "LogicalExpression" || expression.type === "ConditionalExpression";

  if (conditional && rendersJsx(expression)) return "$conditional";
}

const jsxGroupSpacing = {
  meta: {
    fixable: "whitespace",
    schema: [
      {
        type: "object",
        additionalProperties: {
          type: "array",
          items: { type: "string" },
        },
      },
    ],
    messages: { separate: "Leave a blank line before this JSX group." },
  },
  create(context) {
    const groups = new Map(Object.entries(context.options[0] ?? {}));
    const { text } = context.sourceCode;

    return {
      JSXElement(node) {
        const boundaries = groups.get(tagName(node.openingElement.name));
        if (!boundaries) return;

        const children = node.children.filter(
          (child) => child.type !== "JSXText" || !/^[ \t\r\n]*$/.test(child.value),
        );

        for (let index = 1; index < children.length; index++) {
          const child = children[index];
          const previous = children[index - 1];
          if (!boundaries.includes(childName(child)) || !childName(previous)) continue;

          const range = [previous.range[1], child.range[0]];
          const gap = text.slice(...range);
          const singleBreak = /^[ \t]*(\r?\n)[ \t]*$/.exec(gap);
          if (!singleBreak) continue;

          const newline = singleBreak[1];
          context.report({
            node: child,
            messageId: "separate",
            fix: (fixer) => fixer.replaceTextRange(range, gap.replace(newline, newline + newline)),
          });
        }
      },
    };
  },
};

export default {
  meta: { name: "nelcota-readability" },
  rules: { "jsx-group-spacing": jsxGroupSpacing },
};
