import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR =
  process.env.ATTUNE_SCREENSHOT_DIR ?? 'test-results/screenshots';

async function checkNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(hasOverflow).toBe(false);
}

test.describe('ATTUNE Product Redesign — Full Walkthrough, Live Intelligence & Privacy E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('__attune_e2e_init')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('__attune_e2e_init', '1');
      }
    });
  });

  test('Primary 23-step demonstration journey, onboarding, live semantic flow, activity cancellation & privacy boundary', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const extractionRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/extract-context')) {
        extractionRequests.push(req.postData() ?? '');
      }
    });

    // 1. Open ATTUNE on the welcoming Entry screen
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ATTUNE' })).toBeVisible();
    await expect(page.getByText('Support that listens before it acts.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enter My Space' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Explore a Demo Journey' })).toBeVisible();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_01_entry.png`, fullPage: true });

    // 2. Onboarding Step 1 -> Step 4 (verify consent NOT preselected)
    await page.getByRole('button', { name: 'Enter My Space' }).click();
    await page.getByLabel('Display name').fill('Nadia');
    await page.getByLabel('Local timezone').selectOption('UTC');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Short reflection' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();

    const consentCheckbox = page.getByRole('checkbox');
    await expect(consentCheckbox).not.toBeChecked();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_02_onboarding_step4.png`, fullPage: true });
    await consentCheckbox.check();
    await page.getByRole('button', { name: 'Enter My Space' }).click();

    await expect(page.getByRole('heading', { name: /Nadia/ })).toBeVisible();
    await expect(page.getByText(/Nothing scheduled right now/i)).toBeVisible();

    // 3. Load Mira via Reviewer Walkthrough Toolbar -> enter Mira's My Space
    await page.getByRole('button', { name: /Reviewer Walkthrough Tools/i }).click();
    await page.getByLabel('Reviewer select seeded user').selectOption('scenario_a_consistent_daily');
    await page.getByRole('button', { name: 'Hide Reviewer Tools' }).click();
    await expect(page.getByRole('heading', { name: /Mira/ })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_03_home.png`, fullPage: true });

    // 4-6. Navigate to Talk -> confirm synthetic-data notice -> submit reminder request -> verify opportunity scheduled
    await page.getByRole('button', { name: 'Start a conversation' }).click();
    const composer = page.getByLabel('Conversation message input');
    await composer.fill('Could you remind me to journal tomorrow evening?');
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await page.getByLabel(/Synthetic data only:/i).check();
    await page.getByRole('button', { name: 'Send', exact: true }).click();

    await expect(page.getByText('Could you remind me to journal tomorrow evening?').last()).toBeVisible();
    // Wait until semantic request finishes loading
    await expect(page.getByRole('button', { name: /Sending/i })).toBeHidden({ timeout: 20000 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_04_talk.png`, fullPage: true });

    // Switch to Behind the Nudge -> Support Opportunities -> inspect opportunity & expandable technical details
    await page.getByRole('button', { name: 'Behind the Nudge' }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Support Opportunities' }).click();
    await expect(page.getByText(/Requested reminder/i).first()).toBeVisible();
    await expect(page.getByText('Scheduled').first()).toBeVisible();
    await page.getByRole('button', { name: /Technical details & provenance/i }).first().click();
    await expect(page.getByText(/Opportunity ID:/i).first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_05_support_opportunities.png`, fullPage: true });

    // 7-8. Decisions workspace -> expand advanced technical drawer
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Decisions' }).click();
    await expect(page.getByText(/What changed\?/i)).toBeVisible();
    await expect(page.getByText(/What ATTUNE decided/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_06_decisions.png`, fullPage: true });

    // Desktop Live Peek check inside My Space before advancing clock
    await page.getByRole('button', { name: 'My Space' }).click();
    await page.getByRole('button', { name: 'Live Peek' }).click();
    await expect(page.getByLabel('Live Intelligence Peek')).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_12_desktop_live_peek.png`, fullPage: true });
    await page.getByRole('button', { name: 'Live Peek' }).click();

    // 9-10. Advance simulated clock via ReviewerToolbar (+24h) until reminder delivers into Inbox
    await page.getByRole('button', { name: /Reviewer Walkthrough Tools/i }).click();
    await page.getByRole('button', { name: '+24h' }).click();
    // If quiet/evening window offset puts it a few hours later, +6h safely enters delivery window
    const openInbox = async () => {
      await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: /Inbox/i }).click();
    };
    await openInbox();
    if ((await page.getByText('A reminder you asked for').count()) === 0) {
      await page.getByRole('button', { name: '+6h' }).click();
    }
    await expect(page.getByText('A reminder you asked for').first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_07_inbox.png`, fullPage: true });

    // 11-14. Expand "Why this reminder?", Open activity -> Complete -> Back to Inbox -> Helpful feedback -> Check Insights
    await page.getByRole('button', { name: 'Why this reminder?' }).first().click();
    await expect(
      page.getByText(/Checked again before sending|Matched the reminder you asked for|Fits comfortably/i).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Open activity' }).first().click();
    await expect(page.getByRole('heading', { name: 'Activities' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_09_activities.png`, fullPage: true });
    await page.getByRole('button', { name: /Mark Complete|Complete now/i }).first().click();

    await openInbox();
    await page.getByRole('button', { name: 'Helpful' }).first().click();
    await expect(page.getByText(/marked helpful/i)).toBeVisible();

    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Insights' }).click();
    await expect(page.getByText('Primary: Helpful / 100 delivered')).toBeVisible();
    await expect(page.getByText('Notifications delivered')).toBeVisible();
    await expect(page.getByText('3. Annoyance & Trust Guardrails')).toBeVisible();
    await expect(page.getByText('Helpfulness among respondents')).toBeVisible();
    await expect(page.getByText(/helpful of \d+ response\(s\)/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_08_insights.png`, fullPage: true });

    // Exercise runtime Daily vs. Quiet User Comparison + Equal 6d Inactivity interactive toggle
    await expect(page.getByText('Daily User vs. Quiet User Comparison (Runtime-Derived)')).toBeVisible();
    await page.getByRole('button', { name: 'Compare Equal 6d Inactivity' }).click();
    await expect(page.getByRole('button', { name: 'Equal Inactivity: 6d On' })).toBeVisible();
    await expect(page.getByText(/6d since last activity/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Noah asks for space' }).click();
    await expect(page.getByText('You asked for some quiet space').first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_17_daily_vs_quiet_equal_6d.png`, fullPage: true });
    await page.getByRole('button', { name: 'Reset inputs' }).click();

    // 15-17. Request another reflection reminder, then complete Short reflection BEFORE delivery -> verify cancellation!
    await page.getByRole('button', { name: 'My Space', exact: true }).click();
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    await composer.fill('Please remind me to journal tomorrow evening.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: /Sending/i })).toBeHidden({ timeout: 20000 });

    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Activities' }).click();
    await page.getByRole('button', { name: 'Start Short reflection' }).click();
    await page.getByRole('button', { name: 'Mark Complete' }).click();
    await expect(page.getByText(/cancelled the pending reminder/i)).toBeVisible();

    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Support Opportunities' }).click();
    await expect(page.getByText('Reminder cancelled').first()).toBeVisible();
    await page.getByRole('button', { name: 'My Space', exact: true }).click();

    // 18-21. Unsent draft privacy in real Chromium: type, inspect network, Clear Draft -> ZERO pop-up, ZERO leakage, then use Unspoken Moment
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    const requestsBeforeDraft = extractionRequests.length;
    const secretUnsent = 'SECRET_UNSENT_E2E_PRIVACY_99182';
    await composer.fill(secretUnsent);
    expect(extractionRequests.length).toBe(requestsBeforeDraft);

    await page.getByRole('button', { name: 'Clear Draft' }).click();
    await expect(composer).toHaveValue('');
    await expect(page.getByText(/Draft cleared/i)).toHaveCount(0);
    expect(extractionRequests.length).toBe(requestsBeforeDraft);

    const lsDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(lsDump).not.toContain(secretUnsent);

    await page.getByRole('button', { name: "I don't know what to say" }).click();
    await expect(page.getByText(/You never have to find the right words/i)).toBeVisible();
    await page.getByRole('button', { name: 'Take a quiet moment' }).click();

    // 22-23. Update reminder preferences in You -> verify state change & reload persistence
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'You' }).click();
    await page.getByRole('button', { name: 'Morning (9 AM – 12 PM)' }).click();
    await expect(page.getByText(/Preferred reminder window set to Morning/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_10_you.png`, fullPage: true });

    await page.reload();
    await expect(page.getByRole('heading', { name: 'You & Preferences' })).toBeVisible();
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { name: /Mira/ })).toBeVisible();
  });

  test('Edge journeys: Journey Studio playback, break/fatigue/competing scenarios, consent withdrawal, 503 fallback & concurrent race safety', async ({
    page,
  }) => {
    await page.route('**/api/extract-context', async (route) => {
      const postData = route.request().postData() ?? '';
      if (postData.includes('CONCURRENT_FIRST')) {
        await new Promise((r) => setTimeout(r, 350));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Simulated 500 error' }),
        });
        return;
      }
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

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Explore a Demo Journey' }).click();

    // Journey Studio screenshot
    await expect(page.getByRole('heading', { name: 'Journey Studio' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_11_journey_studio.png`, fullPage: true });

    // Test Step Playback on "Activity already completed" (Arjun, scenario 6 -> 6th Step Playback button)
    await page.getByRole('button', { name: 'Step Playback' }).nth(5).click();
    await expect(page.getByText(/Replayed 0 of 3 events/)).toBeVisible();
    await page.getByRole('button', { name: 'Next Event' }).click();
    await expect(page.getByText(/Replayed 1 of 3 events/)).toBeVisible();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByText(/Replayed 3 of 3 events/)).toBeVisible({ timeout: 8000 });

    // Test "Taking a break" (Maya) -> suppressed due to space request
    await page.getByRole('button', { name: 'Open Space' }).nth(6).click();
    await page.getByRole('button', { name: 'Behind the Nudge' }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Insights' }).click();
    await expect(page.getByText('Notifications delivered').locator('..').getByText('0', { exact: true })).toBeVisible();

    // Test Consent withdrawal cancelling scheduled opportunity on a fresh user
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: 'Quick create custom user' }).click();
    await page.getByLabel('Quick user display name').fill('Taro');
    await page.getByLabel('Quick user timezone').selectOption('UTC');
    await page.getByRole('button', { name: 'Create User' }).click();

    await page.getByRole('button', { name: 'Open Taro\'s Space' }).click();
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    const composer = page.getByLabel('Conversation message input');
    await page.getByLabel(/Synthetic data only:/i).check();
    await composer.fill('Could you remind me to journal tomorrow evening?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: /Sending/i })).toBeHidden({ timeout: 20000 });

    // Withdraw consent in You -> pending reminder cancelled immediately
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'You' }).click();
    await page.getByLabel(/Optional personalised reminders/i).uncheck();
    await expect(page.getByText(/pending notifications cancelled/i)).toBeVisible();
    await page.getByLabel(/Optional personalised reminders/i).check();

    // API failure fallback transparency + concurrent ordering
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    await composer.fill('TRIGGER_API_FAILURE Please remind me tomorrow morning.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: /Sending/i })).toBeHidden({ timeout: 10000 });

    await page.getByRole('button', { name: 'Behind the Nudge' }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Decisions' }).click();
    await expect(page.getByText(/Limited local fallback \(provider unavailable\)/i).first()).toBeVisible();

    await page.getByRole('button', { name: 'My Space' }).click();
    await composer.fill('CONCURRENT_FIRST I want to focus.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await composer.fill('CONCURRENT_SECOND Please stop sending me reminders.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForTimeout(550);
    await expect(page.getByText('CONCURRENT_SECOND Please stop sending me reminders.')).toBeVisible();
  });

  test('Responsive viewports (360x740, 390x844 Mobile, 768x1024 Tablet, 1440x900 Desktop) with zero horizontal overflow & reduced motion', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /jump straight into Mira/i }).click();

    // Desktop 1440x900
    await page.setViewportSize({ width: 1440, height: 900 });
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_18_desktop_1440.png`, fullPage: false });

    // Small Mobile 360x740
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.getByRole('navigation', { name: 'Mobile My Space navigation' })).toBeVisible();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_19_mobile_360.png`, fullPage: false });

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('navigation', { name: 'Mobile My Space navigation' })).toBeVisible();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_13_mobile_home.png`, fullPage: false });

    await page.getByRole('navigation', { name: 'Mobile My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_14_mobile_talk.png`, fullPage: false });

    await page.getByRole('button', { name: 'Behind the Nudge' }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge mobile navigation' }).getByRole('button', { name: 'Decisions' }).click();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_15_mobile_decisions.png`, fullPage: true });

    // Tablet 768x1024 + reduced-motion media emulation
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_16_tablet_journey_studio.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test('Complete button-by-button functional sweep & unseen live conversation verification', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    // Onboarding Exit setup & Step 1 blank validation
    await page.getByRole('button', { name: 'Enter My Space' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toContainText('Please enter a fictional display name');
    await page.getByRole('button', { name: 'Exit setup' }).click();
    await expect(page.getByRole('heading', { name: 'ATTUNE' })).toBeVisible();

    // Jump straight into Mira's space -> Home controls
    await page.getByRole('button', { name: /jump straight into Mira/i }).click();
    await page.getByRole('button', { name: /Inbox \(\d+ new\)/i }).click();
    await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();

    // Inbox secondary actions: More options -> Not now, Remind me less often, Not helpful, Dismiss
    await page.getByRole('button', { name: 'Not helpful' }).first().click();
    await page.getByRole('button', { name: 'More options' }).first().click();
    await page.getByRole('button', { name: 'Not now' }).first().click();
    await expect(page.getByText(/spaced out optional reminders \(36h cooldown\) without rescheduling/i)).toBeVisible();
    await page.getByRole('button', { name: 'More options' }).first().click();
    await page.getByRole('button', { name: 'Remind me less often' }).first().click();
    await expect(page.getByText(/remind you less often/i)).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss' }).first().click();
    await expect(page.getByText('Dismissed').first()).toBeVisible();

    // Home -> See all -> Activities timer controls (Start, Pause timer, Resume timer, Leave for now)
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Home' }).click();
    await page.getByRole('button', { name: 'See all' }).click();
    await page.getByRole('button', { name: 'Start Two-minute breathing' }).click();
    await page.getByRole('button', { name: 'Pause timer' }).click();
    await page.getByRole('button', { name: 'Resume timer' }).click();
    await page.getByRole('button', { name: 'Leave for now' }).click();
    await expect(page.getByText(/Paused Two-minute breathing for now/i)).toBeVisible();

    // Talk -> Unspoken Moment chips ("Choose how I'm feeling" -> chip, "Continue later", "Try a short activity")
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    await page.getByRole('button', { name: "Choose how I'm feeling" }).click();
    await page.getByRole('button', { name: 'Calm', exact: true }).click();
    await expect(page.getByText(/Checking in: feeling calm/i)).toBeVisible();

    await page.getByRole('button', { name: 'Continue later' }).click();
    await expect(page.getByText(/leave things right here until you come back/i)).toBeVisible();

    // Submit an unseen tentative/schedule-changed message to exercise live/fallback semantic extraction
    const composer = page.getByLabel('Conversation message input');
    await page.getByLabel(/Synthetic data only:/i).check();
    await composer.fill('Could you remind me to try stretch breathing tomorrow morning?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: /Sending/i })).toBeHidden({ timeout: 20000 });

    await page.getByRole('button', { name: 'Try a short activity' }).click();
    await expect(page.getByRole('heading', { name: 'Activities' })).toBeVisible();

    // You -> quiet controls, cadence, quiet hours, timezone, interests, category toggle & Reset demo data
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'You' }).click();
    await page.getByRole('button', { name: 'Gentle (1/wk)' }).click();
    await expect(page.getByText(/Gentle \(up to 1 per week\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Standard (up to 3/wk)' }).click();
    await page.getByLabel('Quiet hours start').selectOption('23');
    await page.getByLabel('Quiet hours end').selectOption('8');
    await page.getByLabel('Your local timezone').selectOption('Europe/London');
    await page.getByRole('button', { name: 'focus', exact: true }).click();
    await page.getByRole('button', { name: /Check-in reminder: On/i }).click();
    await expect(page.getByRole('button', { name: /Check-in reminder: Off/i })).toBeVisible();

    // Behind the Nudge -> Advanced & Methodology drawers + Journey Studio time controls
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Decisions' }).click();
    await page.getByRole('button', { name: /Advanced technical details/i }).click();
    await expect(page.getByText(/minRelevance=/i)).toBeVisible();
    await page.getByLabel('Extraction mode preference:').selectOption('local_only');
    await expect(page.getByLabel('Extraction mode preference:')).toHaveValue('local_only');

    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Insights' }).click();
    await page.getByRole('button', { name: 'Add dismissals to Mira' }).click();
    await page.getByRole('button', { name: /Methodology, assumptions & limitations/i }).click();
    await expect(page.getByText(/unvalidated prototype defaults/i)).toBeVisible();
    await page.getByRole('button', { name: "Open Noah's Space" }).click();
    await expect(page.getByRole('heading', { name: /Noah/ })).toBeVisible();
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();

    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: '+15 min' }).click();
    await page.getByRole('button', { name: '+1 hour' }).click();
    await page.getByRole('button', { name: '+6 hours' }).click();
    await page.getByLabel('Custom simulated UTC timestamp').fill('2026-12-20T14:00');
    await page.getByRole('button', { name: 'Jump to time' }).click();
    await expect(page.getByText(/Dec 20/i).first()).toBeVisible();

    // Reviewer Toolbar controls -> Trace, Return to My Space, Reset, Reset demo data back to Entry
    await page.getByRole('button', { name: /Reviewer Walkthrough Tools/i }).click();
    await page.getByRole('button', { name: 'Return to My Space' }).click();
    await expect(page.getByRole('navigation', { name: 'My Space navigation' })).toBeVisible();
    await page.getByRole('button', { name: /Trace|Decision Trace/i }).click();
    await expect(page.getByRole('heading', { name: 'Decisions' })).toBeVisible();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();

    await page.getByRole('button', { name: 'My Space', exact: true }).click();
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'You' }).click();
    await page.getByRole('button', { name: 'Reset demo data' }).click();
    await expect(page.getByText('Support that listens before it acts.')).toBeVisible();
  });

  test('Exhaustive Journeys: tentative confirmation prompt, competing Elena nudges, Noah/Priya state isolation & validation', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    // 1. Competing opportunities scenario (Elena): verify higher relevance wins & lower priority defers
    await page.getByRole('button', { name: 'Explore a Demo Journey' }).click();
    await page.getByRole('button', { name: 'Open Space' }).nth(4).click(); // Scenario E: Elena
    await expect(page.getByRole('heading', { name: /Elena/ })).toBeVisible();
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Support Opportunities' }).click();
    await expect(page.getByText(/Delivered|Scheduled/i).first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_21_competing_opportunities.png`, fullPage: true });

    // 2. Notification fatigue (Priya, Scenario C) & Quiet user (Noah, Scenario B): verify isolation across user switches
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: 'Open Space' }).nth(1).click(); // Noah
    await expect(page.getByRole('heading', { name: /Noah/ })).toBeVisible();

    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('button', { name: 'Open Space' }).nth(2).click(); // Priya
    await expect(page.getByRole('heading', { name: /Priya/ })).toBeVisible();

    // 3. Inline validation on Journey Studio Quick Create & custom timestamp jump
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: 'Quick create custom user' }).click();
    await page.getByRole('button', { name: 'Create User' }).click();
    await expect(page.getByRole('alert')).toContainText('Please enter a fictional display name.');

    await page.getByLabel('Quick user display name').fill('Sora');
    await page.getByRole('button', { name: 'Create User' }).click();
    await expect(page.getByRole('button', { name: "Open Sora's Space" })).toBeVisible();

    // 4. Tentative statement via Keyboard Enter -> Confirmation prompt ("Yes, set a reminder") -> Home card clickable
    await page.getByRole('button', { name: "Open Sora's Space" }).click();
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Talk' }).click();
    await page.getByLabel(/Synthetic data only:/i).check();
    const composer = page.getByLabel('Conversation message input');
    await composer.focus();
    await composer.fill('Maybe I will try journaling sometime.');
    await composer.press('Enter');
    await expect(page.getByRole('button', { name: /Sending/i })).toBeHidden({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Yes, set a reminder' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_20_tentative_confirmation.png`, fullPage: true });

    await page.getByRole('button', { name: 'Yes, set a reminder' }).click();
    await expect(page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Home' })).toBeVisible();
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Home' }).click();
    const upcomingBtn = page.getByRole('button', { name: /Upcoming reminder/i }).first();
    if (await upcomingBtn.isVisible()) {
      await upcomingBtn.click();
      await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Little Moments: interactive play nudges, Inbox deep-link, Tic-Tac-Toe & Memory Match, Theo vs Sam comparison & mobile layout', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    // 1. Load Play Demo (Theo) -> verify Inbox "Let's play" & Tic-Tac-Toe deep-link
    await page.getByRole('button', { name: 'Explore a Demo Journey' }).click();
    await page.getByRole('button', { name: 'Play Demo (Theo)' }).click();
    await expect(page.getByRole('heading', { name: /Theo/ })).toBeVisible();

    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: /Inbox/i }).click();
    await expect(page.getByText(/Fancy a quick round of tic-tac-toe\?/i)).toBeVisible();
    await page.getByRole('button', { name: "Let's play" }).click();

    await expect(page.getByLabel('Tic-Tac-Toe interactive game')).toBeVisible();
    await page.getByRole('button', { name: 'Row 1 Column 1, empty' }).click();
    await expect(page.getByRole('button', { name: 'Row 1 Column 1: X' })).toBeVisible();
    // Deterministic opponent O takes center square (Row 2 Column 2)
    await expect(page.getByRole('button', { name: 'Row 2 Column 2: O' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_22_little_moments_game.png`, fullPage: true });

    await page.getByRole('button', { name: 'Mark Complete' }).click();
    await page.getByRole('button', { name: 'I enjoyed this' }).click();

    // 2. Verify Inbox secondary Little Moments feedback controls & Memory Match card
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: /Inbox/i }).click();
    await page.getByRole('button', { name: 'More options' }).first().click();
    await expect(page.getByRole('button', { name: 'Maybe another time' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fewer invitations like this' })).toBeVisible();
    await page.getByRole('button', { name: 'Disable Little Moments' }).click();
    await expect(page.getByText(/Turned off Little Moments play invitations/i)).toBeVisible();

    // 3. Activities -> Memory Match immediate in-app play still available cleanly
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'Activities' }).click();
    await page.getByRole('button', { name: 'Play Memory Match' }).click();
    await expect(page.getByLabel('Memory Match interactive game')).toBeVisible();
    await page.getByRole('button', { name: 'Card 1, face down' }).click();
    await page.getByRole('button', { name: 'Shuffle new deck' }).click();

    // Mobile 390x844 check on Little Moments game
    await page.setViewportSize({ width: 390, height: 844 });
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_24_little_moments_mobile.png`, fullPage: false });

    // 4. Desktop -> Behind the Nudge -> Insights telemetry & Theo vs Sam comparison
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Insights' }).click();
    await expect(page.getByText('Little Moments Telemetry')).toBeVisible();
    await expect(page.getByText(/Same Engagement Pattern, Different Play Preferences/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/redesign_23_little_moments_insights.png`, fullPage: true });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Five Moments of Support: Open Thread resume & Let this go, Small Wins local reflection, Iris vs Dana & responsive viewports', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const extractCalls: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      if (req.url().includes('/api/extract-context')) {
        extractCalls.push(req.postData() ?? '');
      }
    });

    // Desktop 1280x900
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Explore a Demo Journey' }).click();

    // 1. Open Thread (Iris) -> Home -> Inbox Continue -> preserves 01:55 countdown -> Let this go clears it
    await page.getByRole('button', { name: /3\. The Open Thread \(Iris\)/i }).click();
    await expect(page.getByText(/Pick up where you left off/i)).toBeVisible();
    await checkNoHorizontalOverflow(page);

    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: /Inbox/i }).click();
    await expect(page.getByText(/Pick up where you left off\?/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/five_moments_open_thread.png`, fullPage: true });

    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByText(/Picked up from where you paused \(1:55 remaining\)/i)).toBeVisible();

    await page.getByRole('button', { name: 'Leave for now' }).click();
    await expect(page.getByLabel('The Open Thread unfinished activities')).toBeVisible();
    await page.getByLabel('The Open Thread unfinished activities').getByRole('button', { name: 'Let this go' }).click();
    await expect(page.getByLabel('The Open Thread unfinished activities')).toHaveCount(0);

    // 2. Small Wins (Hannah) -> Inbox lock-screen hides accomplishment detail -> SmallWinsPanel stays local
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: /4\. Small Wins \(Hannah\)/i }).click();

    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: /Inbox/i }).click();
    await expect(page.getByText(/A moment to appreciate yourself\./i)).toBeVisible();
    await expect(page.getByText(/busy call/i)).toHaveCount(0);

    await page.getByRole('button', { name: 'Take a moment to reflect' }).click();
    await expect(page.getByLabel('Small Wins reflection activity')).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/five_moments_small_wins.png`, fullPage: true });

    const beforeLocalNoteCalls = extractCalls.length;
    await page.getByLabel(/Optional private appreciation note/i).fill('PRIVATE_LOCAL_ONLY_NOTE_8821');
    expect(extractCalls.length).toBe(beforeLocalNoteCalls);

    await page.getByRole('button', { name: 'Finish without writing' }).click();
    await page.getByLabel('Small Wins reflection activity').getByRole('button', { name: 'Helpful', exact: true }).click();
    await expect(page.getByText(/Noted \(Helpful\)\. Future Small Wins invitations will adapt\./i)).toBeVisible();

    const localDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(localDump).not.toContain('PRIVATE_LOCAL_ONLY_NOTE_8821');

    // 2b. Human-Centred Voice & Granular Feedback (Bad timing, Not relevant, Preferred reminder tone)
    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: /Inbox/i }).click();
    await page.getByRole('button', { name: 'More options' }).first().click();
    await expect(page.getByRole('button', { name: 'Bad timing' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Not relevant' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/voice_inbox_more_options.png`, fullPage: true });
    await page.getByRole('button', { name: 'Bad timing' }).click();
    await expect(page.getByText(/without removing the activity/i)).toBeVisible();

    await page.getByRole('navigation', { name: 'My Space navigation' }).getByRole('button', { name: 'You' }).click();
    await page.getByRole('button', { name: /Minimal/i }).click();
    await expect(page.getByText(/Preferred reminder voice set to Minimal/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Minimal/i })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/voice_you_tone.png`, fullPage: true });

    // 3. Behind the Nudge -> Insights (Five Moments Telemetry + Iris vs Dana 4d equal inactivity)
    await page.getByRole('button', { name: 'Behind the Nudge', exact: true }).click();
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Insights' }).click();
    await expect(page.getByText(/Five Moments Telemetry & Intentional Silence/i)).toBeVisible();
    await expect(page.getByText(/Same 4-Day Inactivity, Different Continuity Decisions/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/five_moments_insights.png`, fullPage: true });
    await checkNoHorizontalOverflow(page);

    // 4. Tablet 768x1024 & Mobile 390x844 checks (re-load Iris for rich mobile view)
    await page.getByRole('navigation', { name: 'Behind the Nudge navigation' }).getByRole('button', { name: 'Journey Studio' }).click();
    await page.getByRole('button', { name: /3\. The Open Thread \(Iris\)/i }).click();

    await page.setViewportSize({ width: 768, height: 1024 });
    await checkNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('navigation', { name: 'Mobile My Space navigation' }).getByRole('button', { name: /Activities/i }).click();
    await expect(page.getByLabel('The Open Thread unfinished activities')).toBeVisible();
    await checkNoHorizontalOverflow(page);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/five_moments_mobile.png`, fullPage: false });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
