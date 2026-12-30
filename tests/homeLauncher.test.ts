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
    assert.ok(root.includes(selectedGroup.summary));
    assert.ok(root.includes(`data-tone="${selectedGroup.tone}"`));
    const list = renderToStaticMarkup(createElement(HomeView, { ...props, selectedGroup }));
    assert.equal(list.match(/class="tool-row"/g)?.length, selectedGroup.items.length);
    assert.ok(!list.includes('class="lab-card"'));
    for (const item of selectedGroup.items) {
      assert.ok(list.includes(item.label));
      assert.ok(list.includes(item.desc));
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
  for (const [index, group] of ALL_HOME_GROUPS.entries()) {
    const ordered = group.items.map(item => item.id);
    assert.deepEqual(ids(group.number), ordered);
    assert.deepEqual(ids(String(index + 1)), ordered);
    assert.deepEqual(ids(group.label).slice(0, ordered.length), ordered);
  }
});

test('Both the short name and every former name lead directly to the same tool', () => {
  for (const { items } of ALL_HOME_GROUPS) {
    for (const item of items) {
      for (const label of [item.label, ...(item.aliases ?? [])]) {
        assert.equal(searchHomeTools(label)[0]?.item.id, item.id, label);
      }
    }
  }
  assert.equal(searchHomeTools('التوزيع التراكمي')[0].item.label, 'تتبّع حرف');
  assert.equal(searchHomeTools('مختبر الاكتشاف الحر')[0].group.label, 'الاكتشاف');
  assert.equal(searchHomeTools('حدود المقاطع')[0].item.id, 'passages');
});
