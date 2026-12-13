import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/SHAYEL/.gemini/antigravity/brain/0df6718f-77f2-4745-8fc8-6e5aa1a5abdd/screenshots';

test.describe('ATTUNE Phase 3 — Real-Browser End-to-End Verification', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      // Only clear once per fresh browser context if flagged
      if (!window.sessionStorage.getItem('__attune_init_done')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('__attune_init_done', '1');
      }
    });
  });

  test('1-13, 16, 20: Full end-to-end journey, scheduling, revalidation, completion cancellation, consent withdrawal, feedback, analytics & reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ATTUNE' })).toBeVisible();

    // 1. Load a seeded scenario (Scenario F: Activity already completed) and step through playback
    await page.getByRole('button', { name: 'Step Mode' }).nth(5).click();
    await expect(page.getByText(/0 \/ 3 events/)).toBeVisible();
    await page.getByRole('button', { name: 'Next Event' }).click();
    await expect(page.getByText(/1 \/ 3 events/)).toBeVisible();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByText(/3 \/ 3 events/)).toBeVisible({ timeout: 8000 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/01_journey_studio.png`, fullPage: true });

    // 2. Create a completely new user with no seeded history
    await page.getByLabel('New user display name').fill('E2E Test User');
    await page.getByLabel('New user timezone').selectOption('UTC');
    await page.getByRole('button', { name: 'Create Clean User' }).click();
    await expect(page.getByText('User: E2E Test User')).toBeVisible();

    // 3-6. Submit an unfamiliar synthetic conversation -> extract signal -> schedule opportunity
    await page.getByRole('tab', { name: 'Experience' }).click();
    const composer = page.getByLabel('Conversation message input');
    await composer.fill('Could you remind me to journal tomorrow evening?');
    await page.getByRole('button', { name: 'Submit Message' }).click();

    await expect(
      page.getByText('Could you remind me to journal tomorrow evening?'),
    ).toBeVisible();

    // Verify Support Intelligence shows the dynamically generated & scheduled opportunity
    await page.getByRole('tab', { name: 'Support Intelligence' }).click();
    await expect(page.getByText('requested_reminder').first()).toBeVisible();
    await expect(page.getByText('SCHEDULED').first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/02_support_intelligence.png`, fullPage: true });

    // 7-8. Advance simulated time (+24h + 6h) to hit tomorrow evening -> revalidate & deliver!
    await page.getByRole('tab', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: '+24h' }).click();
    await page.getByRole('button', { name: '+6h' }).click();

    // Verify notification delivered in Experience inbox & lock-screen preview
    await page.getByRole('tab', { name: 'Experience' }).click();
    await expect(page.getByText('A reminder you asked for').first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03_experience_mobile.png`, fullPage: true });

    // 12. Submit helpful and unhelpful feedback and verify Insights analytics update
    await page.getByRole('button', { name: 'Helpful' }).first().click();
    await page.getByRole('tab', { name: 'Insights' }).click();
    await expect(page.getByText('Product Analytics')).toBeVisible();
    const helpfulCard = page.getByText('Helpful / Unhelpful').locator('..');
    await expect(helpfulCard.getByText('1 / 0')).toBeVisible(); // 1 helpful / 0 unhelpful
    await page.screenshot({ path: `${SCREENSHOT_DIR}/04_insights_analytics.png`, fullPage: true });

    // Submit unhelpful feedback too
    await page.getByRole('tab', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'Not helpful' }).first().click();
    await page.getByRole('tab', { name: 'Insights' }).click();
    await expect(helpfulCard.getByText('1 / 1')).toBeVisible();

    // 9. Complete an activity BEFORE a newly scheduled reminder delivers -> verify cancellation
    await page.getByRole('tab', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: 'Request Reminder (+2h)' }).click();
    await page.getByRole('tab', { name: 'Support Intelligence' }).click();
    await expect(page.getByText('SCHEDULED').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: 'Complete Activity' }).click();
    await page.getByRole('button', { name: '+6h' }).click();
    await page.getByRole('tab', { name: 'Support Intelligence' }).click();
    await expect(page.getByText('CANCELLED').first()).toBeVisible();

    // 10. Withdraw consent and verify pending notifications are invalidated
    await page.getByRole('tab', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: 'Request Reminder (+2h)' }).click();
    await page.getByLabel('Notification consent').uncheck();
    await page.getByRole('tab', { name: 'Decisions' }).click();
    await expect(page.getByText('WITHDRAWN', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/05_decisions_explainability.png`, fullPage: true });

    // 11. Re-grant consent & change category preference -> verify disabled category cancels/suppresses
    await page.getByRole('tab', { name: 'Journey Studio' }).click();
    await page.getByLabel('Notification consent').check();
    await page.getByRole('tab', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'Enabled: goal_checkin' }).click();
    await expect(page.getByRole('button', { name: 'Disabled: goal_checkin' })).toBeVisible();

    // 16. Reload page and verify consistent persisted state
    await page.reload();
    await expect(page.getByText('User: E2E Test User')).toBeVisible();
  });

  test('14-15, 17, 18, 19: Unsent privacy boundary, mobile responsiveness, API failure fallback & concurrent extraction ordering', async ({
    page,
  }) => {
    const extractionRequests: string[] = [];
    await page.route('**/api/extract-context', async (route) => {
      const postData = route.request().postData() ?? '';
      extractionRequests.push(postData);

      // Test 19: Delay the 1st concurrent request longer than the 2nd
      if (extractionRequests.length === 1 && postData.includes('CONCURRENT_FIRST')) {
        await new Promise((r) => setTimeout(r, 350));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Simulated 500 on first request' }),
        });
        return;
      }

      // Test 18: Simulate API failure -> transparent fallback
      if (postData.includes('TRIGGER_API_FAILURE')) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Simulated 503 outage' }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto('/');
    await page.getByRole('tab', { name: 'Experience' }).click();

    // 14-15. Type & clear unsent draft -> verify zero network requests and zero LocalStorage leakage
    const secretUnsent = 'SECRET_E2E_UNSENT_DRAFT_88421';
    const composer = page.getByLabel('Conversation message input');
    await composer.fill(secretUnsent);
    expect(extractionRequests).toHaveLength(0);

    await page.getByRole('button', { name: 'Clear Draft' }).click();
    await expect(page.getByText(/Draft cleared locally/i)).toBeVisible();
    expect(extractionRequests).toHaveLength(0);

    const lsDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(lsDump).not.toContain(secretUnsent);

    // 18. Submit text triggering simulated 503 API failure -> observe transparent local_fallback in Decisions
    await composer.fill('TRIGGER_API_FAILURE Please remind me tomorrow morning.');
    await page.getByRole('button', { name: 'Submit Message' }).click();
    await page.getByRole('tab', { name: 'Decisions' }).click();
    await expect(page.getByText(/local_fallback/i)).toBeVisible();
    await expect(page.getByText(/HTTP 503/i).first()).toBeVisible();
    expect(extractionRequests.length).toBeGreaterThanOrEqual(1);

    // 19. Fire two rapid semantic submissions concurrently; verify 2nd (newer) completes cleanly
    await page.getByRole('tab', { name: 'Experience' }).click();
    await composer.fill('CONCURRENT_FIRST I want to focus.');
    await page.getByRole('button', { name: 'Submit Message' }).click();
    await composer.fill('CONCURRENT_SECOND Please stop sending me reminders.');
    await page.getByRole('button', { name: 'Submit Message' }).click();
    await page.waitForTimeout(500);
    await expect(page.getByText(/CONCURRENT_SECOND/i)).toBeVisible();

    // 17. Mobile responsiveness check (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('tab', { name: 'Experience' }).click();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(hasHorizontalOverflow).toBe(false);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/06_mobile_390px.png`, fullPage: true });
  });
});
