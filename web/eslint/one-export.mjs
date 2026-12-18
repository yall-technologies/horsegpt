// Rule: a file in features/<mini-app>/actions/ or /services/ exports exactly one function.
// Types may be exported beside it. Anything else (a second function, a constant) fails.
const isTypeOnly = (node) =>
  node.exportKind === "type" ||
  ["TSTypeAliasDeclaration", "TSInterfaceDeclaration"].includes(node.declaration?.type);

function exportedNames(node) {
  if (isTypeOnly(node)) return [];
  if (node.type === "ExportDefaultDeclaration") return ["default"];
  if (node.declaration?.declarations) return node.declaration.declarations.map((d) => d.id.name);
  if (node.declaration?.id) return [node.declaration.id.name];
  return (node.specifiers ?? []).filter((s) => s.exportKind !== "type").map((s) => s.exported.name);
}

export const oneExport = {
  meta: { type: "problem", schema: [], messages: { many: "One exported function per file here (found {{n}}: {{names}}). Split it." } },
  create(context) {
    const names = [];
    return {
      "ExportNamedDeclaration, ExportDefaultDeclaration, ExportAllDeclaration"(node) {
        names.push(...(node.type === "ExportAllDeclaration" ? ["*"] : exportedNames(node)));
      },
      "Program:exit"(program) {
        if (names.length > 1) context.report({ node: program, messageId: "many", data: { n: names.length, names: names.join(", ") } });
      },
    };
  },
};
