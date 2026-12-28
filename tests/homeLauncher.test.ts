import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DisplayModePicker } from '../src/components/DisplayModePicker';
import { HomeView, ToolPath, searchHomeTools } from '../src/components/HomeView';
import { ALL_HOME_GROUPS } from '../src/data/labCatalog';

test('First visit offers exactly two labelled, illustrated choices', () => {
  const html = renderToStaticMarkup(createElement(DisplayModePicker, { onChoose() {} }));
  assert.equal(html.match(/data-ui-mode-option=/g)?.length, 2);
  assert.match(html, /<img src="\/mode-interface.jpg"/);
  assert.match(html, /<img src="\/mode-bars.jpg"/);
  assert.equal(html.match(/aria-haspopup="dialog"/g)?.length, 2);
  assert.match(html, /data-ui-mode-option="default".*?واجهة/);
  assert.match(html, /data-ui-mode-option="classic-reader".*?شرائط/);
});

test('Home separates the six labs from their tools and keeps each tool reachable', () => {
  const props = {
    homeResetNonce: 0, lastActiveTab: 'quran-reader' as const, hasEnteredLab: false,
    onSelectTool() {}, onSelectGroup() {}, onOpenMethodology() {},
  };
  const root = renderToStaticMarkup(createElement(HomeView, { ...props, selectedGroup: null }));
  assert.match(root, /open-relations[^>]*title="مختبر العلاقات والاكتشاف التلقائي"/);
  assert.equal(root.match(/class="lab-card"/g)?.length, 6);
  assert.ok(!root.includes('class="tool-row"'));
  for (const selectedGroup of ALL_HOME_GROUPS) {
    assert.ok(root.includes(selectedGroup.label));
    assert.ok(!root.includes(selectedGroup.shortSummary));
    const list = renderToStaticMarkup(createElement(HomeView, { ...props, selectedGroup }));
    assert.equal(list.match(/class="tool-row"/g)?.length, selectedGroup.items.length);
    assert.ok(!list.includes('class="lab-card"'));
    for (const item of selectedGroup.items) {
      assert.ok(!list.includes(item.researchBrief));
      if (item.id === 'methodology-reference') continue;
      const path = renderToStaticMarkup(createElement(ToolPath, {tab: item.id, onGoHome() {}}));
      assert.ok(path.includes(selectedGroup.label), item.id);
    }
  }
});

test('Tool search ranks names first and supports Arabic spelling variants and multiple phrases', () => {
  const ids = (q: string) => searchHomeTools(q).map(({item}) => item.id);
  assert.equal(ids('المُتشابِهات')[0], 'mutashabihat-lab');
  assert.equal(ids('قراءه المصحف ')[0], 'quran-reader');
  assert.equal(ids('فاجئني')[0], 'relations');
  assert.deepEqual(ids('فهرس السور/مقارنة الكلمات').slice(0, 2), ['explorer', 'word-comparator']);
  assert.deepEqual(ids(' / '), []);
});
