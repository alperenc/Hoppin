import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { centeredControlLayout, nativeTouchTarget } from '../src/lib/controlLayout';

describe('compact controls', () => {
  it('centers content along both axes while preserving native minimum touch targets', () => {
    expect(centeredControlLayout).toEqual({ alignItems: 'center', justifyContent: 'center' });
    expect(nativeTouchTarget('ios', { minHeight: 28 })).toEqual({ minWidth: 44, minHeight: 44 });
    expect(nativeTouchTarget('android', { minHeight: 40 })).toEqual({ minWidth: 48, minHeight: 48 });
    expect(nativeTouchTarget('android', { minWidth: 56, minHeight: 56 })).toEqual({ minWidth: 56, minHeight: 56 });
    expect(nativeTouchTarget('web', { minHeight: 28 })).toBeUndefined();
  });

  it('applies the shared centering primitive to compact actions, leaving content cards alone', () => {
    const primitive = readFileSync('src/components/AppTouchable.tsx', 'utf8');
    expect(primitive).toContain('style={[controlStyles.centered, style]}');
    expect(primitive).toContain('const target = nativeTouchTarget(Platform.OS, resolved)');
    expect(primitive).toContain('centered: centeredControlLayout');
    const tabs = ['home', 'passport', 'discover'];
    for (const tab of tabs) {
      const source = readFileSync(`app/(tabs)/${tab}/index.tsx`, 'utf8');
      expect(source).toContain('<AppControl style={styles.emptyTrailAction}');
    }
    const trails = readFileSync('app/(tabs)/passport/index.tsx', 'utf8');
    expect(trails).toMatch(/<AppControl\s+key=\{ALL_COUNTRIES\}/);
    expect(trails).toContain('<TouchableOpacity key={trail.id}');
  });

  it('prevents new single-label actions from bypassing the centered control', () => {
    const files = ['app', 'src/components'].flatMap(dir => readdirSync(dir, { recursive: true })
      .filter(file => String(file).endsWith('.tsx')).map(file => `${dir}/${file}`));
    const violations: string[] = [];
    for (const file of files) {
      const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      // Only inspect usages of our base primitive, including local import aliases.
      const names = new Set<string>();
      for (const stmt of source.statements) {
        if (!ts.isImportDeclaration(stmt) || !stmt.moduleSpecifier.getText(source).includes('AppTouchable')) continue;
        const bindings = stmt.importClause?.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) {
          if ((element.propertyName ?? element.name).text === 'AppTouchable') names.add(element.name.text);
        }
      }
      const visit = (node: ts.Node) => {
        if (ts.isJsxElement(node) && names.has(node.openingElement.tagName.getText(source))) {
          const children = node.children.filter(child => !ts.isJsxText(child) || child.getText(source).trim());
          if (children.length === 1 && ts.isJsxElement(children[0]) && children[0].openingElement.tagName.getText(source) === 'Text') {
            violations.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations).toEqual([]);
  });
});
