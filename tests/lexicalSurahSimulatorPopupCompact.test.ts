import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

describe('Lexical Surah Simulator Popup Modal Compact Layout Audit', () => {

  test('1. Modal structure has compact vertical spacing and expanded content viewport', () => {
    const filePath = path.resolve(process.cwd(), 'src/components/LexicalSurahSimulator.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    const modal = content.slice(content.indexOf('{inspectedSurahData && ('), content.lastIndexOf('</Modal>'));
    // One viewport for controls, verses and footer. Actual heights and focus are measured in browser/popup.mjs.
    assert.equal(modal.match(/overflow-y-auto/g)?.length, 1);
    assert.doesNotMatch(modal, /max-h-\[\d+vh\]/);
    assert.match(modal, /سورة \{inspectedSurahData.surahNumber\}/);
    assert.match(modal, /سورة \{inspectedSurahData.surahName\}/);
    assert.match(modal, /aria-label="إغلاق النافذة"/);
    for (const [label, field] of [
      ['عدد آيات السورة', 'totalAyahs'],
      ['الآيات المتضمنة للألفاظ', 'allAyahs.length'],
      ['إجمالي ورود الألفاظ في السورة', 'totalWordsInSurah'],
    ]) {
      const line = modal.split('\n').find(line => line.includes(label + ':'));
      assert.ok(line?.includes('{inspectedSurahData.' + field + '}'), label);
    }
    assert.ok(modal.includes('{item.percentageOfWord}٪'));
  });

  test('2. All interactive features are intact in popup modal', () => {
    const filePath = path.resolve(process.cwd(), 'src/components/LexicalSurahSimulator.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    assert.ok(content.includes('handleNavigateSurah'), 'Surah navigation prev/next must be preserved');
    assert.ok(content.includes('onOpenInReader'), 'Open in reader button must be preserved');
    assert.ok(content.includes('setModalWordFilter'), 'Word filtering buttons must be preserved');
    assert.ok(content.includes('modalSearchQuery'), 'Search input must be preserved');
    assert.ok(content.includes('setAyahLayout'), 'Parallel vs Sequential view toggle must be preserved');
    assert.ok(content.includes('HighlightedAyahText'), 'Highlighted ayah text must be preserved');
    assert.ok(content.includes('handleCopyCitation'), 'Copy citation button must be preserved');
  });
});
