import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { buildWidget } from './build-widget.mjs';
import { mountActivity } from './module-host.mjs';

const summary = { id: 'summary', type: 'summary', content: { text: 'A synthetic passage about careful observation.' }, attempts: [], knowledgeSourceRefs: [{ anchor: { page: 1 } }] };
const result = { content: [], structuredContent: { modules: [summary], notes: [] }, _meta: { noteWidgetKey: 'synthetic-only', evidencePreviews: { summary: [{ title: 'Synthetic source', page: 1, excerpt: 'Careful observation.' }] }, evidenceUrls: { summary: ['https://source.test/'] } } };
const evidence = process.env.SUPERVISOR_UI_EVIDENCE;
for (const width of [360, 640]) for (const theme of ['light', 'dark']) {
  test(`production widget controls ${width} ${theme}`, async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let saveCount = 0;
    const frame = await mountActivity(page, await buildWidget(), {}, result, async ({ name }) => {
      if (name === 'save_note') { saveCount++; await new Promise(resolve => setTimeout(resolve, 300)); return { isError: true, content: [{ type: 'text', text: 'Synthetic failure' }] }; }
      return result;
    }, undefined, { theme });
    await frame.getByRole('heading', { name: 'Summary' }).waitFor();
    const measurements = await frame.locator('main').evaluate(async main => {
      await document.fonts.ready;
      const style = getComputedStyle(document.body);
      return { scoped: main.hasAttribute('data-modules'), font: style.fontFamily, fontLoaded: [...document.fonts].some(f => f.family === 'Inter' && f.status === 'loaded'), size: style.fontSize, theme: document.documentElement.dataset.theme, viewport: !!document.querySelector('meta[name=viewport]') };
    });
    assert.deepEqual(measurements, { scoped: true, font: 'Inter, system-ui, sans-serif', fontLoaded: true, size: '14px', theme, viewport: true });
    const actions = frame.locator('button:not(.citation-marker)');
    assert.equal(await actions.count(), await frame.locator('button.ui-button').count(), 'every action uses shared chrome');
    assert.equal(await frame.getByRole('button', { name: /Continue/ }).evaluate(el => getComputedStyle(el).minHeight), '28px');
    const citation = frame.getByRole('button', { name: 'Source 1', exact: true });
    assert.equal((await citation.boundingBox()).height, 24);
    await citation.click();
    await frame.getByRole('dialog').waitFor({ state: 'visible' });
    await frame.getByRole('button', { name: 'Close', exact: true }).click();
    const passage = frame.locator('.markdown').filter({ hasText: summary.content.text });
    await passage.evaluate(el => {
      const range = document.createRange(); range.selectNodeContents(el);
      getSelection().removeAllRanges(); getSelection().addRange(range);
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const box = frame.getByRole('textbox', { name: 'Add a note' });
    await box.waitFor();
    await box.fill('First line\nSecond line\nThird line\nFourth line\nFifth line');
    const height = (await box.boundingBox()).height;
    const save = frame.getByRole('button', { name: /Save/ });
    await save.focus();
    assert.equal((await box.boundingBox()).height, height, 'toolbar focus preserves multiline height');
    const geometry = await save.evaluate(el => { const s = getComputedStyle(el); const k = getComputedStyle(el.querySelector('kbd')); return { height: el.getBoundingClientRect().height, radius: s.borderRadius, padding: s.padding, keyHeight: k.height, keySize: k.fontSize }; });
    assert.deepEqual(geometry, { height: 28, radius: '6px', padding: '5px 8px 5px 6px', keyHeight: '16px', keySize: '10px' });
    const normal = await save.evaluate(el => getComputedStyle(el).backgroundColor);
    await save.hover();
    assert.notEqual(await save.evaluate(el => getComputedStyle(el).backgroundColor), normal);
    await box.focus();
    await box.press('Tab');
    assert.equal(await save.evaluate(el => getComputedStyle(el).outlineWidth), '2px');
    await save.click();
    await frame.locator('button[aria-busy=true]').waitFor();
    assert.equal(await save.isDisabled(), true);
    assert.equal(await box.getAttribute('readonly'), '');
    await frame.getByText('Could not save. Reopen the note and try again.').waitFor();
    assert.equal(saveCount, 1);
    assert.match(await box.inputValue(), /Fifth line/);
    await page.evaluate(theme => window.changeTheme(theme), theme === 'light' ? 'dark' : 'light');
    await frame.locator(`html[data-theme=${theme === 'light' ? 'dark' : 'light'}]`).waitFor();
    await page.evaluate(theme => window.changeTheme(theme), theme);
    await frame.locator(`html[data-theme=${theme}]`).waitFor();
    if (evidence) {
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: `${evidence}/${width}-${theme}.png`, fullPage: true });
      await writeFile(`${evidence}/${width}-${theme}.json`, JSON.stringify({ measurements, geometry, multilineHeight: height, saveCount }, null, 2));
    }
  });
}

test('coarse pointer keeps usable source and action targets', async t => {
  const browser = await chromium.launch(); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  const frame = await mountActivity(page, await buildWidget(), {}, result, async () => result, undefined, { theme: 'light' });
  const citation = frame.getByRole('button', { name: 'Source 1', exact: true });
  await citation.waitFor();
  assert.equal((await citation.boundingBox()).height, 44);
  assert.ok(Math.abs((await frame.getByRole('button', { name: /Continue/ }).boundingBox()).height - 44) < .01);
  await citation.tap();
  const dialog = frame.getByRole('dialog'); await dialog.waitFor({ state: 'visible' });
  const bounds = await dialog.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 360, 'source preview fits phone width');
  await frame.getByRole('button', { name: 'Close', exact: true }).tap();
  await dialog.waitFor({ state: 'hidden' });
});

test('production upload uses shared controls and retains actionable validation', async t => {
  const browser = await chromium.launch(); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://upload.test/**', route => route.fulfill({ json: { pending: true }, headers: { 'access-control-allow-origin': '*' } }));
  const html = (await buildWidget()).replace('<main aria-live=', '<main data-upload="true" aria-live=');
  const frame = await mountActivity(page, html, {}, { content: [], structuredContent: { uploadUrl: 'https://upload.test/source', knowledgeSourceId: 'synthetic-source' } }, async () => result, undefined, { theme: 'light' });
  const choose = frame.getByRole('button', { name: 'Choose PDF' });
  await frame.getByText('Choose a PDF to begin.').waitFor();
  assert.equal(await choose.isEnabled(), true);
  assert.equal(await choose.evaluate(el => el.classList.contains('ui-button')), true);
  await frame.locator('input[type=file]').setInputFiles({ name: 'empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
  await frame.getByText('Choose a non-empty PDF up to 3 MiB.').waitFor();
  assert.equal(await choose.isEnabled(), true);
});
