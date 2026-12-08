import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Saella design-system guards (DESIGN.md mục 2 "Control", PATTERNS.md 9.13). The rules in the docs were not
// enough on their own: agents still hand-built controls and native tooltips, so lint now refuses them.

const RAW_CONTROLS = new Set(["button", "input", "select", "textarea"]);
// Elements whose title= reaches the DOM: lowercase tags and the shadcn parts that pass it through.
const TITLE_TARGETS = /^([a-z]+|TableCell|TableHead|Badge|Button|Link|Item)$/;

const attr = (opening, name) =>
  opening.attributes.find((a) => a.type === "JSXAttribute" && a.name.name === name);

/** The nearest JSX element that contains this one, skipping {…} and ternaries in between. */
function parentElement(node) {
  let p = node.parent?.parent; // opening element → its element → upwards
  while (p && p.type !== "JSXElement") p = p.parent;
  return p;
}

/** Every string literal inside a className value, including inside cn(…) calls. */
function classText(value) {
  if (!value) return "";
  if (value.type === "Literal") return String(value.value);
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (n.type === "Literal" && typeof n.value === "string") out.push(n.value);
    if (n.type === "TemplateElement") out.push(n.value.raw);
    for (const k of Object.keys(n)) if (k !== "parent") walk(n[k]);
  };
  walk(value);
  return out.join(" ");
}

// Tooltips are read at a glance (PATTERNS.md 9.13, designer 2026-12-03): one short sentence of what matters, never a
// paragraph. Static text in Hint label= / LockedTip reason= is counted; each ${…} counts as one word.
const HINT_MAX_WORDS = 10;
function hintTexts(n) {
  if (!n) return [];
  if (n.type === "JSXExpressionContainer") return hintTexts(n.expression);
  if (n.type === "Literal" && typeof n.value === "string") return [n.value];
  if (n.type === "TemplateLiteral") return [n.quasis.map((q) => q.value.cooked).join(" x ")];
  if (n.type === "ConditionalExpression") return [...hintTexts(n.consequent), ...hintTexts(n.alternate)];
  if (n.type === "LogicalExpression") return [...hintTexts(n.left), ...hintTexts(n.right)];
  return [];
}
const words = (t) => t.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const saella = {
  rules: {
    "short-hint": {
      meta: { type: "suggestion", schema: [] },
      create: (context) => ({
        JSXOpeningElement(node) {
          if (node.name.type !== "JSXIdentifier" || !/^(Hint|LockedTip)$/.test(node.name.name)) return;
          const a = attr(node, node.name.name === "Hint" ? "label" : "reason");
          for (const t of hintTexts(a?.value)) {
            const n = words(t);
            if (n <= HINT_MAX_WORDS) continue;
            context.report({
              node: a,
              message: `Tooltip ${n} từ, tối đa ${HINT_MAX_WORDS}: một câu ngắn, chỉ điều người dùng cần, không lặp chữ đã thấy trên màn (PATTERNS.md 9.13). Dài hơn thì đưa vào ⓘ, sheet hoặc trang con.`,
            });
          }
        },
      }),
    },
    "no-raw-control": {
      meta: { type: "problem", schema: [] },
      create: (context) => ({
        JSXOpeningElement(node) {
          if (node.name.type !== "JSXIdentifier" || !RAW_CONTROLS.has(node.name.name)) return;
          // Hidden file input opened by a Button: shadcn has no file picker.
          if (attr(node, "type")?.value?.value === "file") return;
          // Wrapped by a shadcn component through asChild: allowed.
          const parent = parentElement(node);
          if (parent && attr(parent.openingElement, "asChild")) return;
          context.report({
            node,
            message: `Không tự vẽ <${node.name.name}>: dùng Button / Input / Select / Textarea / Item của shadcn, hoặc ListRow, ChipRemove (DESIGN.md mục 2 "Control"). Thẻ thô chỉ được nằm trong component shadcn qua asChild.`,
          });
        },
      }),
    },
    "no-native-title": {
      meta: { type: "problem", schema: [] },
      create: (context) => ({
        JSXOpeningElement(node) {
          if (node.name.type !== "JSXIdentifier" || !TITLE_TARGETS.test(node.name.name)) return;
          const title = attr(node, "title");
          if (!title) return;
          // Text cut with an ellipsis may repeat itself in title=.
          if (/\b(truncate|line-clamp-\d)\b/.test(classText(attr(node, "className")?.value))) return;
          context.report({
            node: title,
            message: 'Không dùng title= native: bọc phần tử bằng <Hint label=…> (PATTERNS.md 9.13). Chỉ chữ bị cắt (class truncate / line-clamp) được giữ title=.',
          });
        },
      }),
    },
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/components/ui/**"],
    plugins: { saella },
    rules: {
      "saella/no-raw-control": "error",
      "saella/no-native-title": "error",
      "saella/short-hint": "error",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build output of the DS surface (next.config.ts distDir).
    ".next-ds/**",
  ]),
]);

export default eslintConfig;
