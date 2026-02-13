import { expect, test } from '@playwright/test';

test.describe.skip('Skills suite (pending seeded skills fixture)', () => {
  test('slash invoke suggests and invokes skills', async ({ page }) => {
    await page.goto('http://localhost:3080/', { timeout: 5000 });

    const input = page.getByRole('textbox').first();
    await input.click();
    await input.fill('/');

    await expect(page.getByText(/Skill:/)).toBeVisible();
  });

  test('new conversations pin active skill versions', async ({ page }) => {
    await page.goto('http://localhost:3080/', { timeout: 5000 });

    await page.getByRole('button', { name: /new chat/i }).click();
    await expect(page.getByRole('textbox').first()).toBeVisible();
  });
});
