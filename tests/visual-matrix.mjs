// Run in the existing visual workflow on its seeded, local clinical preview.
import { writeFile } from 'node:fs/promises';
export async function inspectScreen(page, name, out, errors) {
  const size = page.viewportSize();
  const original = await page.evaluate(() => ({
    dark: document.documentElement.classList.contains('nw-dark'),
    x: scrollX,
    y: scrollY,
  }));
  const rows = [];
  try {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      for (const dark of [false, true]) {
        const key = name + '-' + width + (dark ? '-escuro' : '-claro');
        const result = await page.evaluate(
          async ({ dark }) => {
            document.documentElement.classList.toggle('nw-dark', dark);
            await document.fonts.ready;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            await Promise.allSettled(
              document
                .getAnimations()
                .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
                .map((a) => a.finished),
            );
            await new Promise((resolve) => setTimeout(resolve, 220));
            const root = document.documentElement;
            const dialog = document.querySelector('dialog[open]');
            const excess = Math.max(
              root.scrollWidth - root.clientWidth,
              dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
            );
            const issues = (
              await window.axe.run({
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              })
            ).violations.map((v) => ({
              id: v.id,
              nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
            }));
            return { excess, issues };
          },
          { dark },
        );
        rows.push({ key, ...result });
        if (result.excess > 1 || result.issues.length)
          errors.push(key + ' ' + result.excess + 'px ' + result.issues.map((i) => i.id).join(', '));
        if (result.issues.length || result.excess > 1 || (dark && width === size.width))
          await page.screenshot({
            path: out + '/' + key + '.png',
            animations: 'disabled',
            fullPage: !(await page.locator('dialog[open]').count()),
          });
      }
    }
  } finally {
    await page.setViewportSize(size);
    await page.evaluate(({ dark, x, y }) => {
      document.documentElement.classList.toggle('nw-dark', dark);
      window.scrollTo(x, y);
    }, original);
    await writeFile(out + '/' + name + '-matrix.json', JSON.stringify(rows, null, 2));
  }
}
