import { LAB_GROUPS } from '../src/data/labCatalog';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Openings Lab Organizational Placement & Top Navbar Tool Consolidation', () => {
  const rootDir = process.cwd();
  const navbarSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/Navbar.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');

  test('1. Surah openings and phonetics each appear in exactly one subject section', () => {
    const sectionsFor = (id: string) => LAB_GROUPS.flatMap(group =>
      group.items.filter(item => item.id === id).map(() => group.label)
    );
    assert.deepEqual(sectionsFor('openings-families'), ['السور']);
    assert.deepEqual(sectionsFor('letters-phonetics'), ['الحروف']);
    assert.deepEqual(sectionsFor('letters-comparator'), ['الحروف']);
  });

  test('2. No lab component renders local ToolGuideButton, SectionHelpButton, openGuide, or openQuery', () => {
    const componentsDir = path.resolve(rootDir, 'src/components');
    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          files.push(...walk(full));
        } else if (e.isFile() && (e.name.endsWith('.tsx') || e.name.endsWith('.ts'))) {
          files.push(full);
        }
      }
      return files;
    };

    const allowedFiles = new Set([
      path.resolve(rootDir, 'src/components/Navbar.tsx'),
      path.resolve(rootDir, 'src/components/toolGuide/ToolGuideButton.tsx'),
      path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx'),
    ]);

    const allComponentFiles = walk(componentsDir);
    for (const filePath of allComponentFiles) {
      const src = fs.readFileSync(filePath, 'utf8');
      const rel = path.relative(rootDir, filePath);
      assert.equal(src.includes('openQuery('), false, `openQuery() call found in ${rel}`);
      assert.equal(src.includes('useQueryDrawer'), false, `useQueryDrawer reference found in ${rel}`);
      assert.equal(src.includes('الاستعلامات'), false, `الاستعلامات button/label found in ${rel}`);
      assert.equal(src.includes('<SectionHelpButton'), false, `Local <SectionHelpButton found in ${rel}`);
      if (allowedFiles.has(filePath)) continue;
      assert.equal(src.includes('<ToolGuideButton'), false, `Local <ToolGuideButton found in ${rel}`);
      assert.equal(src.includes('openGuide('), false, `Local openGuide() call found in ${rel}`);
    }
  });

  test('3. Top Navbar hosts Tool Guide control beside Appearance (Zoom) and Theme Toggle without Queries', () => {
    assert.ok(navbarSrc.includes('<ToolGuideButton'), 'Navbar must expose ToolGuideButton');
    assert.ok(navbarSrc.includes('openGuide(activeTab)'), 'Navbar overflow menu must open ToolGuide via openGuide');
    assert.ok(navbarSrc.includes('دليل الأداة'), 'Navbar must expose دليل الأداة');
    assert.equal(navbarSrc.includes('openQuery'), false, 'Navbar must not call openQuery');
    assert.equal(navbarSrc.includes('الاستعلامات'), false, 'Navbar must not expose الاستعلامات');
  });

  test('4. QueryDrawer artifacts are completely deleted and ToolGuide components stay intact and independent', () => {
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/components/QueryDrawer.tsx')), false);
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/context/QueryDrawerContext.tsx')), false);
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/components/SectionHelpModal.tsx')), false);
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/data/sectionGuides.ts')), false);

    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/context/ToolGuideContext.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/ToolGuideButton.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/AdvancedGuideView.tsx')));
  });
});
