import { test, expect, type Page } from '@playwright/test';

// The parts that move: the typing line, the photo slideshow and the drawings. The first two start by
// themselves, so both have a pause button and both stop after one round (WCAG 2.2.2).

const shots = (page: Page) => page.locator('.shots');
const photo = (page: Page) => page.locator('.shots-count');
const showSlides = (page: Page) => shots(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
// The number of the photo that fills the strip, measured from its scroll position.
const onScreen = (page: Page) =>
  page.locator('.shots-strip').evaluate((el) => {
    const [a, b] = Array.from(el.children) as HTMLElement[];
    return Math.round(el.scrollLeft / (b.offsetLeft - a.offsetLeft)) + 1;
  });
// The progress bar is the clock of the slideshow: running, paused, or none when it does not play.
const clock = (page: Page) =>
  page.evaluate(() => document.getAnimations().find((a) => (a as CSSAnimation).animationName === 'shot-time')?.playState ?? 'none');
// This fills the bar at once instead of waiting 6 seconds.
const fillBar = (page: Page) =>
  page.evaluate(() => {
    const bar = document.getAnimations().find((a) => (a as CSSAnimation).animationName === 'shot-time');
    if (!bar) throw new Error('the slideshow is not playing');
    bar.finish();
  });

// Puts the timers of the page in the hands of the test: playTimers(until) runs them back to back, without waiting.
// page.clock waits a moment after each timer, which is slow for the some 600 letters of the typing line.
const ownTimers = (page: Page) =>
  page.addInitScript(() => {
    const due = new Map<number, { at: number; run: () => void }>();
    let now = 0;
    let id = 0;
    window.setTimeout = ((run: () => void, ms = 0) => {
      due.set(++id, { at: now + ms, run });
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (timer) => void due.delete(timer as number);
    (window as any).playTimers = (until: number, afterEach = () => {}) => {
      for (;;) {
        const next = [...due].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) return;
        due.delete(next[0]);
        now = next[1].at;
        next[1].run();
        afterEach();
      }
    };
  });

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('typing line pauses on a whole phrase and plays again', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    const text = page.locator('#typedText');
    const button = page.locator('.typed-play');
    const phrases = await page.locator('.typed-size').allTextContents();
    await expect(button).toHaveAccessibleName('Pause the typing text');
    await page.clock.runFor(3200);
    expect(phrases).not.toContain(await text.textContent());
    await button.click();
    await expect(button).toHaveAccessibleName('Play the typing text');
    const paused = await text.textContent();
    expect(phrases).toContain(paused);
    await page.clock.runFor(10_000);
    expect(await text.textContent()).toBe(paused);
    await button.press('Enter');
    await expect(button).toHaveAccessibleName('Pause the typing text');
    await page.clock.runFor(1000);
    expect(await text.textContent()).not.toBe(paused);
  });

  test('typing line shows every phrase once, stops on the first one and never moves the page', async ({ page }) => {
    await ownTimers(page);
    await page.goto('/id/');
    const { phrases, shown, heights } = await page.evaluate(() => {
      const row = document.querySelector('.typed-row')!;
      const text = document.querySelector('#typedText')!;
      const phrases = Array.from(row.querySelectorAll('.typed-size'), (el) => el.textContent!);
      const shown = [text.textContent!];
      const heights = new Set([row.getBoundingClientRect().height]);
      (window as any).playTimers(60_000, () => {
        if (text.textContent !== shown.at(-1)) shown.push(text.textContent!);
        heights.add(row.getBoundingClientRect().height);
      });
      return { phrases, shown, heights: [...heights] };
    });
    expect(shown.length).toBeGreaterThan(300); // letter by letter
    expect(shown.filter((t) => phrases.includes(t))).toEqual([...phrases, phrases[0]]);
    expect(heights).toHaveLength(1);
    await expect(page.locator('.typed-row')).not.toHaveClass(/is-playing/);
    await expect(page.locator('.typed-play')).toHaveAccessibleName('Putar teks mengetik');
  });

  test('a web font that arrives late does not move the page below the typing line', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route('**/*.woff2', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/id/', { waitUntil: 'domcontentloaded' });
    // Distance from the typing line to the text below, and what is left of it under the longest phrase.
    const measure = () =>
      page.evaluate(() => {
        const below = document.querySelector('.intro')!.getBoundingClientRect().top;
        const ends = Array.from(document.querySelectorAll('.typed-size')).flatMap((el) => {
          const text = document.createRange();
          text.selectNodeContents(el);
          return Array.from(text.getClientRects(), (r) => r.bottom);
        });
        return { offset: below - document.querySelector('.typed-row')!.getBoundingClientRect().top, room: below - Math.max(...ends) };
      });
    // document.fonts.check() is no use here: WebKit answers yes before the file is there.
    const archivo = () => page.evaluate(() => Array.from(document.fonts).some((face) => face.status === 'loaded'));
    expect(await archivo()).toBe(false);
    const fallback = await measure();
    release();
    await expect.poll(archivo).toBe(true);
    const final = await measure();
    expect(final.offset).toBeCloseTo(fallback.offset, 0);
    for (const m of [fallback, final]) expect(m.room).toBeGreaterThan(16);
  });

  test('slideshow plays one round while it is on screen and stops on the first photo', async ({ page }) => {
    await page.goto('/');
    expect(await clock(page)).toBe('paused');
    await showSlides(page);
    await expect.poll(() => clock(page)).toBe('running');
    for (const n of [2, 3, 4, 1]) {
      await fillBar(page);
      await expect(photo(page)).toHaveText(`${n} / 4`);
      await expect.poll(() => onScreen(page)).toBe(n);
    }
    expect(await clock(page)).toBe('none');
    await expect(page.locator('.shots-play')).toHaveAccessibleName('Play the slideshow');
  });

  test('slideshow waits while the pointer or the keyboard focus is on it', async ({ page, isMobile }) => {
    await page.goto('/');
    await showSlides(page);
    await expect.poll(() => clock(page)).toBe('running');
    await page.locator('.shot a').first().focus();
    await expect.poll(() => clock(page)).toBe('paused');
    await page.locator('#achievements .award a').first().evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    await expect.poll(() => clock(page)).toBe('running');
    test.skip(isMobile, 'touch screens have no hover');
    await page.locator('.shot img').first().hover();
    await expect.poll(() => clock(page)).toBe('paused');
    // Pressed on purpose, the play button wins over the pointer that is still on it.
    await page.locator('.shots-play').click();
    await page.locator('.shots-play').click();
    await expect.poll(() => clock(page)).toBe('running');
  });

  test('slideshow pauses with the button, and a swipe stops it on the photo it shows', async ({ page }) => {
    await page.goto('/');
    await showSlides(page);
    const play = page.locator('.shots-play');
    await expect(play).toHaveAccessibleName('Pause the slideshow');
    await play.click();
    await expect(play).toHaveAccessibleName('Play the slideshow');
    await expect(shots(page)).not.toHaveClass(/is-playing/);
    await play.click();
    await expect(shots(page)).toHaveClass(/is-playing/);
    await page.locator('.shots-strip').evaluate((el) => {
      const [a, , c] = Array.from(el.children) as HTMLElement[];
      el.scrollTo({ left: c.offsetLeft - a.offsetLeft, behavior: 'instant' });
    });
    await expect(photo(page)).toHaveText('3 / 4');
    await expect(shots(page)).not.toHaveClass(/is-playing/);
  });

  test('slideshow keeps the right number when a button is pressed again within a second', async ({ page }) => {
    await ownTimers(page);
    await page.goto('/');
    await showSlides(page);
    await page.locator('.shots-next').click();
    await expect.poll(() => onScreen(page)).toBe(2);
    // On a slow device the check of the first move comes when the second has not begun yet: it still sees photo 2.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('.shots-prev')!.click();
      (window as any).playTimers(900);
    });
    await expect(photo(page)).toHaveText('1 / 4');
    await expect.poll(() => onScreen(page)).toBe(1);
    await expect(photo(page)).toHaveText('1 / 4');
  });

  test('drawings are drawn when they scroll into view', async ({ page }) => {
    await page.goto('/');
    const pics = page.locator('#do .pic');
    await expect(pics).toHaveCount(3);
    await expect(pics.first()).not.toHaveClass(/\bin\b/);
    for (let i = 0; i < 3; i++) {
      await pics.nth(i).scrollIntoViewIfNeeded();
      await expect(pics.nth(i)).toHaveClass(/\bin\b/);
    }
    const line = pics.first().locator('.ln').last();
    await expect.poll(() => line.evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset))).toBe(0);
  });
});

test.describe('with reduced motion', () => {
  test('nothing starts by itself and the drawings are complete', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.typed-play')).toBeHidden();
    await expect(page.locator('.is-playing')).toHaveCount(0);
    await showSlides(page);
    await expect(shots(page)).not.toHaveClass(/is-held/);
    await expect(page.locator('.is-playing')).toHaveCount(0);
    await expect(page.locator('.pic .ln').first()).toHaveCSS('stroke-dasharray', 'none');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('next and previous show the right photo, from the last back to the first', async ({ page }) => {
    await page.goto('/');
    await showSlides(page);
    const next = page.locator('.shots-next');
    for (const n of [2, 3, 4, 1]) {
      await next.click();
      await expect(photo(page)).toHaveText(`${n} / 4`);
      await expect.poll(() => onScreen(page)).toBe(n);
    }
    await page.locator('.shots-prev').press('Enter');
    await expect(photo(page)).toHaveText('4 / 4');
    await expect.poll(() => onScreen(page)).toBe(4);
    await expect(page.locator('.shots-status')).toHaveText(/^Photo 4 of 4: .{20,}/);
  });

  test('the play button still works for visitors who ask for it', async ({ page }) => {
    await page.goto('/');
    await showSlides(page);
    await page.locator('.shots-play').click();
    await expect(shots(page)).toHaveClass(/is-playing/);
    await fillBar(page);
    await expect(photo(page)).toHaveText('2 / 4');
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, reducedMotion: 'no-preference' });

  test('photos and drawings are there, buttons that need a script are not', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.shots-ctl')).toBeHidden();
    await expect(page.locator('.typed-play')).toBeHidden();
    await expect(page.locator('#typedText')).toBeVisible();
    await expect(page.locator('.shot img')).toHaveCount(4);
    await expect(page.locator('.shot img').first()).toBeVisible();
    await expect(page.locator('#do .pic').first()).toBeVisible();
    await expect(page.locator('.pic .ln').first()).toHaveCSS('stroke-dasharray', 'none');
  });
});
