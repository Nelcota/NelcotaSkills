function tagName(node) {
  if (node.type === "JSXIdentifier") return node.name;
  if (node.type === "JSXMemberExpression") {
    return `${tagName(node.object)}.${tagName(node.property)}`;
  }
}

function rendersJsx(node) {
  return node.type === "JSXElement" || node.type === "JSXFragment";
}

function childName(node) {
  if (node.type === "JSXElement") return tagName(node.openingElement.name);
  if (node.type === "JSXFragment") return "$fragment";
  if (node.type !== "JSXExpressionContainer") return;

  const expression = node.expression;
  const logical = expression.type === "LogicalExpression" && rendersJsx(expression.right);
  const ternary =
    expression.type === "ConditionalExpression" &&
    (rendersJsx(expression.consequent) || rendersJsx(expression.alternate));

  if (logical || ternary) return "$conditional";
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
