import ts from "typescript";

const KEY_NAME = /^(?:Escape|Enter|Tab|Space|Backspace|Delete|Shift|Control|Alt|Meta|Home|End|Page(?:Up|Down)|Arrow\w+|Key[A-Z]|Digit\d)$/;

const FONT_STACK = /,\s*(?:sans-serif|serif|monospace)$/;
const LOOKUP = /^(?:includes|indexOf|has|startsWith|endsWith)$/;

/** Strings that start like a sentence and are neither thrown, compared, looked up, fonts nor names of keys. */
export function literalTexts(file: string, code: string): string[] {
  const found: string[] = [];
  const isLookedUp = ({ parent }: ts.Node): boolean =>
    ts.isCallExpression(parent) && ts.isPropertyAccessExpression(parent.expression) && LOOKUP.test(parent.expression.name.text);
  const isCompared = ({ parent }: ts.Node): boolean =>
    ts.isCaseClause(parent) || ts.isElementAccessExpression(parent) || (ts.isBinaryExpression(parent) && /^[!=]==?$/.test(parent.operatorToken.getText()));
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isLiteralTypeNode(node) || ts.isThrowStatement(node)) return;
    const isWord = (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) && /^\s*[A-ZÄÖÜ][a-zäöü]/.test(node.text);
    if (isWord && !KEY_NAME.test(node.text) && !FONT_STACK.test(node.text) && !isCompared(node) && !isLookedUp(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true));
  return found;
}
