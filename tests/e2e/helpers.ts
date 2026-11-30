import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';

// Firefox 159 crashes when axe reads native ariaLabelledByElements during a scan.
// Affordi uses aria-labelledby attributes, so keep every rule enabled and let axe
// resolve those attributes instead. Remove this once the native getter is fixed.
const firefoxAxeSource = `${axe.source}; axe.configure({
  standards: {
    ariaAttrs: {
      'aria-labelledby': { type: 'idrefs', allowEmpty: true, global: true, prop: '' }
    }
  }
});`;

export async function completeSetup(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Turn prices into working time' })).toBeVisible();
  await page.getByLabel('Take home income').fill('3000');
  await page.getByRole('combobox', { name: 'Pay frequency' }).selectOption('monthly');
  await page.getByRole('radio', { name: 'EUR' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Work starts').fill('09:00');
  await page.getByLabel('Work ends').fill('17:00');
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(5);
  await page.getByRole('button', { name: 'Start calculating' }).click();
  await expect(page.getByRole('heading', { name: 'How much does it cost?' })).toBeVisible();
}

/**
 * Waits until every animation that ends has ended, such as a page settling in, so a position is
 * measured where the layout puts it rather than part way through a movement. An animation that
 * follows scrolling, such as the line under a sheet's title, moves only as the page scrolls.
 */
export async function waitForStillness(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== 'running' ||
          (animation.effect instanceof KeyframeEffect &&
            animation.effect.target instanceof Element &&
            animation.effect.target.getClientRects().length === 0) ||
          !(animation.timeline instanceof DocumentTimeline) ||
          animation.effect?.getComputedTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );
}

/** Audits the page with axe once it is still, so no text is caught part way through fading in. */
export async function expectAccessible(page: Page) {
  await waitForStillness(page);
  const firefox = page.context().browser()?.browserType().name() === 'firefox';
  const builder = new AxeBuilder({ page, ...(firefox ? { axeSource: firefoxAxeSource } : {}) });
  expect((await builder.analyze()).violations).toEqual([]);
}
