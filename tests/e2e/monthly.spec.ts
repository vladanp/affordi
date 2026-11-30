import { expect, test, type Locator, type Page } from '@playwright/test';

import { completeSetup, expectAccessible, waitForStillness } from './helpers';

test.use({ timezoneId: 'UTC' });

type MonthAndYear = [month: string, year: string];

interface Payments {
  first?: MonthAndYear;
  last?: MonthAndYear;
}

async function openMonthly(page: Page) {
  await page.getByRole('link', { name: 'Monthly' }).click();
  await expect(page).toHaveURL(/#monthly$/);
  await expect(page.getByRole('heading', { name: 'What do you pay each month?' })).toBeVisible();
}

async function choosePayment(dialog: Locator, group: string, value?: MonthAndYear) {
  if (value === undefined) return;
  await dialog.getByRole('checkbox', { name: 'Track payments' }).check();
  const fields = dialog.getByRole('group', { name: group });
  await fields.getByRole('combobox', { name: 'Month' }).selectOption(value[0]);
  await fields.getByRole('combobox', { name: 'Year' }).selectOption(value[1]);
}

async function addFixedCost(page: Page, name: string, amount: string, payments: Payments = {}) {
  await page.getByRole('button', { name: 'Add fixed cost' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a fixed cost' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
  await dialog.getByRole('textbox', { name: 'Amount each month' }).fill(amount);
  await choosePayment(dialog, 'First payment', payments.first);
  await choosePayment(dialog, 'Last payment', payments.last);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function addBill(page: Page, name: string, amount?: string) {
  await page.getByRole('button', { name: 'Add bill' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a bill' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
  if (amount !== undefined) {
    await dialog.getByRole('textbox', { name: 'Amount', exact: true }).fill(amount);
  }
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test.describe('Affordi monthly page', () => {
  // These flows include multiple form edits and axe scans on all three engines.
  test.setTimeout(60_000);
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-21T12:00:00Z'));
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
  });

  test('adds, edits, and deletes fixed costs and keeps them after a reload', async ({ page }) => {
    await completeSetup(page);
    await openMonthly(page);
    await expect(page).toHaveTitle('Monthly · Affordi');

    await addFixedCost(page, 'Mortgage', '950', {
      first: ['January', '2024'],
      last: ['March', '2049'],
    });
    await addFixedCost(page, 'Phone', '45');
    const list = page.getByRole('list', { name: 'Fixed costs' });
    await expect(list.getByRole('listitem')).toHaveText([
      /^Mortgage€950\.006 days and 7 hours of work32%.*€31,350\.00 paid · €256,500\.00 leftLast payment: March 2049$/,
      /^Phone€45\.002 hours and 36 minutes of work2%/,
    ]);
    const total = page.locator('.monthly-total');
    await expect(total).toContainText('€995.00');
    await expect(total).toContainText('7 days and 1 hour of work');
    await expect(page.locator('.monthly-left')).toContainText('€2,005.00');
    const loans = page.locator('.fixed-costs-loans');
    await expect(loans).toContainText('€256,500.00');
    await expect(loans).toContainText('€31,350.00 of €287,850.00 paid');
    await expectAccessible(page);

    await page.reload();
    await page.getByRole('button', { name: 'Edit Phone' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit fixed cost' });
    await expect(dialog.getByRole('textbox', { name: 'Amount each month' })).toHaveValue('45');
    await expectAccessible(page);
    await dialog.getByRole('textbox', { name: 'Amount each month' }).fill('50');
    await dialog.getByRole('button', { name: 'Save' }).click();
    const phone = list.getByRole('listitem').nth(1);
    await expect(phone).toContainText('€50.00');
    await expect(page.getByRole('button', { name: 'Edit Phone' })).toBeFocused();
    // The saved row glows for a moment, and the mark goes once the glow ends.
    await expect(phone).toHaveAttribute('data-changed');
    await expect(phone).not.toHaveAttribute('data-changed');

    await page.getByRole('button', { name: 'Edit Phone' }).click();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await page
      .getByRole('dialog', { name: 'Delete Phone?' })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(list.getByRole('listitem')).toHaveCount(1);

    await page.getByRole('link', { name: 'Earnings' }).click();
    // By noon on 21 October the month's pay has covered the mortgage.
    await expect(page.locator('.earnings-fixed-costs .stat-share')).toContainText('100%');
    await expect(page.locator('.earnings-fixed-costs .live-amount')).toHaveText('€950.00');
  });

  test('supports quarterly and yearly fixed cost billing cadences', async ({ page }) => {
    await completeSetup(page);
    await openMonthly(page);

    await page.getByRole('button', { name: 'Add fixed cost' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a fixed cost' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Car insurance');
    await dialog.getByRole('radio', { name: 'Yearly' }).check();
    await dialog.getByRole('textbox', { name: 'Amount each year' }).fill('1200');
    await dialog.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(dialog).toBeHidden();

    const list = page.getByRole('list', { name: 'Fixed costs' });
    await expect(list.getByRole('listitem')).toHaveText([
      /^Car insurance€100\.005 hours and 47 minutes of work3%.*€1,200\.00 a year$/,
    ]);
    await expect(page.locator('.monthly-total')).toContainText('€100.00');
    await expectAccessible(page);

    await page.reload();
    await page.getByRole('button', { name: 'Edit Car insurance' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit fixed cost' });
    await expect(edit.getByRole('radio', { name: 'Yearly' })).toBeChecked();
    await edit.getByRole('radio', { name: 'Quarterly' }).check();
    await edit.getByRole('textbox', { name: 'Amount every 3 months' }).fill('360');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    await expect(list.getByRole('listitem')).toHaveText([
      /^Car insurance€120\.006 hours and 56 minutes of work4%.*€360\.00 every 3 months$/,
    ]);
    await expect(page.locator('.monthly-total')).toContainText('€120.00');
  });

  test('enters bills month by month and averages them', async ({ page }) => {
    await completeSetup(page);
    await openMonthly(page);

    await addBill(page, 'Electricity', '91');
    await addBill(page, 'Water');
    const monthTitle = page.getByRole('heading', { level: 3 });
    const monthTotal = page.locator('.bill-month-total');
    const amount = (name: string) => page.getByRole('textbox', { name, exact: true });
    await expect(monthTitle).toHaveText('October 2026');
    await expect(amount('Electricity')).toHaveValue('91.00');
    await amount('Water').fill('34');
    await amount('Water').press('Enter');
    await expect(amount('Water')).toHaveValue('34.00');
    await expect(monthTotal).toHaveText('Total €125.00');

    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(monthTitle).toHaveText('September 2026');
    await expect(amount('Electricity')).toHaveValue('');
    await amount('Electricity').fill('79');
    await amount('Electricity').press('Enter');
    await expect(amount('Water')).toBeFocused();
    await expect(monthTotal).toHaveText('Total 1 of 2 €79.00');

    // The two recorded monthly totals are €125 and €79, averaging €102.
    await expect(page.locator('.monthly-total')).toContainText('€102.00');
    await expect(page.locator('.monthly-left')).toContainText('€2,898.00');
    await expect(page.getByText('Average €85.00 · 7% below average')).toBeVisible();

    await page.locator('.bills-chart-disclosure > summary').click();
    const chart = page.getByRole('group', { name: 'Bills per month' });
    await chart.focus();
    await page.keyboard.press('End');
    await expect(monthTitle).toHaveText('October 2026');
    await page.keyboard.press('Home');
    await expect(monthTitle).toHaveText('November 2025');
    await expect(monthTotal).toHaveText('No amounts yet.');
    // The month's name opens a list of the last twelve months.
    await page.getByRole('combobox', { name: 'Choose a month' }).selectOption('2026-09');
    await expect(monthTitle).toHaveText('September 2026');
    await expect(amount('Electricity')).toHaveValue('79.00');
    await expectAccessible(page);

    await page.reload();
    await expect(monthTitle).toHaveText('October 2026');
    await expect(amount('Electricity')).toHaveValue('91.00');
    await page.getByRole('button', { name: 'Edit Water' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit bill' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Water and sewage');
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(amount('Water and sewage')).toHaveValue('34.00');

    await page.getByRole('link', { name: 'Earnings' }).click();
    const coverage = page.locator('.earnings-fixed-costs');
    await expect(coverage).toContainText('Bills and fixed costs this month');
    await expect(coverage.locator('.stat-share')).toContainText('100%');
    await expect(coverage.locator('.live-amount')).toHaveText('€102.00');
  });

  test('reads bill amounts from their currency inside each row without widening the page', async ({
    page,
  }) => {
    // Without motion nothing clips the page sideways, so a wide child would scroll it.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await completeSetup(page);
    await openMonthly(page);
    await addBill(page, 'Electricity', '91');
    await addBill(page, 'Heating', '45');
    await addBill(page, 'Water');

    const rows = await page.locator('.bill-row').evaluateAll((items) =>
      items.map((row) => {
        const field = row.querySelector('.bill-row-input')!.getBoundingClientRect();
        const input = row.querySelector('input')!;
        const end =
          row.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(row).paddingRight);
        return { align: getComputedStyle(input).textAlign, inside: field.right <= end + 0.5 };
      }),
    );
    expect(rows).toEqual(Array.from({ length: 3 }, () => ({ align: 'start', inside: true })));
    // The chart's table for screen readers is wider than a phone, and stays out of the layout.
    await expect(page.locator('.chart-data table')).toBeAttached();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });

  test('keeps the page still behind an open dialog', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await completeSetup(page);
    await openMonthly(page);
    await addBill(page, 'Electricity', '91');
    await page.evaluate(() => scrollTo(0, 200));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);

    await page.getByRole('button', { name: 'Add bill' }).click();
    await expect(page.getByRole('dialog', { name: 'Add a bill' })).toBeVisible();
    const top = await page.evaluate(() => scrollY);
    await page.mouse.move(195, 10);
    await page.mouse.wheel(0, 400);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    expect(await page.evaluate(() => scrollY)).toBe(top);

    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top);
  });

  test('fits the tabs, bills, and fixed costs on the narrowest phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await completeSetup(page);
    // Fixed costs and bills had pages of their own, and their links open the monthly page.
    await page.goto('/#bills');
    await expect(page).toHaveTitle('Monthly · Affordi');

    // Each tab label stays on one line and inside its tab.
    const labels = await page
      .getByRole('navigation')
      .getByRole('link')
      .evaluateAll((links) =>
        links.map((link) => {
          const label = link.querySelector('span')!;
          const fontSize = Number.parseFloat(getComputedStyle(label).fontSize);
          return {
            oneLine: label.getBoundingClientRect().height < 2 * fontSize,
            inside: label.scrollWidth <= link.clientWidth,
          };
        }),
      );
    expect(labels).toEqual(Array.from({ length: 3 }, () => ({ oneLine: true, inside: true })));

    await addBill(page, 'District heating and hot water', '1234.56');
    // On the narrowest phones a bill's amount takes the line under its name.
    const name = await page
      .locator('label')
      .filter({ hasText: /^District heating and hot water$/ })
      .boundingBox();
    const field = await page
      .getByRole('textbox', { name: 'District heating and hot water' })
      .boundingBox();
    expect(field!.y).toBeGreaterThan(name!.y + name!.height - 1);

    await page.getByRole('radio', { name: /^Fixed costs/ }).check();
    await addFixedCost(page, 'Home and contents insurance', '1234.56', {
      first: ['December', '1976'],
      last: ['December', '2075'],
    });
    const nav = await page.getByRole('navigation').boundingBox();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const lastRow = await page
      .getByRole('button', { name: 'Edit Home and contents insurance' })
      .boundingBox();
    expect(lastRow!.y + lastRow!.height).toBeLessThanOrEqual(nav!.y);

    await page.getByRole('button', { name: 'Edit Home and contents insurance' }).click();
    const save = page.getByRole('button', { name: 'Save' });
    const cancel = page.getByRole('button', { name: 'Cancel' });
    await expect(save).toBeInViewport();
    // The sheet rises into place first, so its buttons are measured once it has.
    await waitForStillness(page);
    // Cancel and Save share one row, and Delete ends the form above them.
    const [cancelBox, saveBox] = await Promise.all([cancel.boundingBox(), save.boundingBox()]);
    expect(Math.abs(cancelBox!.y - saveBox!.y)).toBeLessThan(1);
    const remove = page.getByRole('button', { name: 'Delete' });
    await remove.focus();
    const deleteBox = await remove.boundingBox();
    expect(deleteBox!.y + deleteBox!.height).toBeLessThanOrEqual(saveBox!.y);
    await cancel.click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});
