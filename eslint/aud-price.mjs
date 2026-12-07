/** @type {import("eslint").Rule.RuleModule} */
export const audPriceRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Fixed human prices are PRICE fields. audPrice() parses a string once.",
    },
    schema: [],
    messages: {
      call: "Do not call audPrice() here. Fixed prices are fields on PRICE from \"@/lib/prices\" (the digits live in src/lib/prices.ts). Call audPrice() only in src/lib/prices.ts, or in src/lib/domains.ts and src/lib/doma.ts when parsing a registrar quote. Example: price: PRICE.businessAbn.",
      literal:
        "Human payment amounts are AudPrice, not a bare string. Use a field on PRICE from \"@/lib/prices\" (for example price: PRICE.businessAbn). A bare string can be negative, scientific notation, or an extra-dotted value that the old toAtomic mis-parsed. Quote-priced routes pass the AudPrice returned by audPrice() in domains.ts or doma.ts. Catalogue copy that is not a charge stays out of the price field.",
    },
  },
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== "Identifier" || callee.name !== "audPrice") return;
        if (filename.endsWith(".test.ts")) return;
        if (
          filename.endsWith("/src/lib/prices.ts") ||
          filename.endsWith("/src/lib/domains.ts") ||
          filename.endsWith("/src/lib/doma.ts")
        ) {
          return;
        }
        context.report({ node, messageId: "call" });
      },
      Property(node) {
        if (node.computed || node.key.type !== "Identifier" || node.key.name !== "price") return;
        const value = node.value;
        if (value.type === "Literal" && typeof value.value === "string") {
          if (value.value.startsWith("0 (")) return;
          context.report({ node: value, messageId: "literal" });
          return;
        }
        if (value.type !== "TemplateLiteral") return;
        const cooked = value.quasis.map((quasi) => quasi.value.cooked ?? "").join("");
        const expressionsArePrices = value.expressions.every((expr) => {
          if (expr.type === "Identifier" && expr.name === "VARIABLE_PRICE") return true;
          return (
            expr.type === "MemberExpression" &&
            !expr.computed &&
            expr.object.type === "Identifier" &&
            expr.object.name === "PRICE" &&
            expr.property.type === "Identifier"
          );
        });
        if (/\d/.test(cooked) || !expressionsArePrices) {
          context.report({ node: value, messageId: "literal" });
        }
      },
    };
  },
};
