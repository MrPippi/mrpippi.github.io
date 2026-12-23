import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

async function run(page: Page, command: string): Promise<void> {
	await page.keyboard.press('/');
	const input = page.locator('[data-chat-input]');
	await input.pressSequentially(command);
	await input.press('Enter');
}

const slot = (page: Page, i: number) => page.locator(`[data-slot="${i}"]`);
const lastChat = (page: Page) => page.locator('[data-chat-log] li').last();

test.describe('物品欄進階', () => {
	test('滑鼠移到格子上顯示原版提示框', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s ender_pearl 3');
		await slot(page, 0).hover();
		const tooltip = page.locator('[data-mc-tooltip]');
		await expect(tooltip).toBeVisible();
		await expect(tooltip).toContainText('終界珍珠 × 3');
		await expect(tooltip).toContainText('傳送到隨機頁面');
		// 丟掉一個，提示框的數量跟著變
		await page.keyboard.press('q');
		await expect(tooltip).toContainText('終界珍珠 × 2');
	});

	test('丟出去的物品點一下撿回來', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s map 2');
		await page.keyboard.press('q');
		await expect(slot(page, 0).locator('.count')).toHaveCount(0);
		const dropped = page.locator('[data-item-thrown]');
		await expect(dropped).toHaveCount(1);
		await dropped.click();
		await expect(dropped).toHaveCount(0);
		await expect(slot(page, 0).locator('.count')).toHaveText('2');
	});

	test('山羊角有冷卻時間，冷卻中不能再吹', async ({ page }) => {
		await page.goto('/');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await run(page, 'give @s goat_horn');
		await slot(page, 0).click();
		await expect(slot(page, 0).locator('.cooldown')).toHaveCount(1);
		await slot(page, 0).click();
		await expect(page.locator('[data-chat-log] li', { hasText: '吹響了山羊角' })).toHaveCount(1);
		// 山羊角不會用掉
		await expect(slot(page, 0).locator('img')).toHaveCount(1);
	});

	test('/kill：背包噴在死亡畫面上，重生前可以撿回來', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s map 3');
		await run(page, 'give @s cake');
		await run(page, 'kill');
		await expect(page).toHaveURL(/\/kill\/$/);
		const drops = page.locator('[data-item-thrown]');
		await expect(drops).toHaveCount(2);
		await expect(page.locator('[data-hotbar]')).not.toHaveClass(/visible/);
		await drops.first().click();
		await expect(drops).toHaveCount(1);
		await expect(page.locator('[data-hotbar]')).toHaveClass(/visible/);
	});

	test('鑽石鎬：按住選單按鈕挖掉它，鎬子少一點耐久度', async ({ page }) => {
		await page.goto('/');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await run(page, 'give @s diamond_pickaxe');
		const banner = page.locator('a.banner[href="/about/"]');
		// 手機長按時不捲動頁面
		await expect(banner).toHaveCSS('touch-action', 'none');
		const box = await banner.boundingBox();
		if (!box) throw new Error('找不到按鈕');
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await expect(banner.locator('.crack')).toHaveCount(1);
		await expect(banner).toHaveCSS('visibility', 'hidden', { timeout: 3000 });
		await page.mouse.up();
		// 挖完沒有換頁
		await expect(page).toHaveURL(/\/$/);
		await expect(slot(page, 0).locator('.durability')).toHaveCount(1);
	});

	test('沒拿鑽石鎬時按鈕照常可以點', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('a.banner[href="/about/"]')).not.toHaveCSS('touch-action', 'none');
		await page.locator('a.banner[href="/about/"]').click();
		await expect(page).toHaveURL(/\/about\/$/);
	});

	test('命名牌：下一句話變成新名字，名牌用掉', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s name_tag');
		await slot(page, 0).click();
		const input = page.locator('[data-chat-input]');
		await expect(input).toBeFocused();
		await input.fill('Steve');
		await input.press('Enter');
		await expect(lastChat(page)).toHaveText('你把名牌掛在自己身上，現在叫做 Steve');
		await expect(slot(page, 0).locator('img')).toHaveCount(0);

		await page.keyboard.press('t');
		await input.fill('嗨');
		await input.press('Enter');
		await expect(lastChat(page)).toHaveText('<Steve> 嗨');
		// 改過名字後訊息前面有皮膚頭像
		await expect(lastChat(page).locator('img.head')).toHaveAttribute('src', 'https://crafthead.net/avatar/Steve/16');
	});

	test('地圖：列出頁面，標出目前位置，Esc 關閉', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/about/');
		await run(page, 'give @s map');
		await slot(page, 0).click();
		const map = page.locator('dialog.site-map');
		await expect(map).toBeVisible();
		await expect(map.locator('a')).toHaveCount(6);
		await expect(map.locator('a[href="/about/"]')).toHaveAttribute('data-state', 'here');
		await page.keyboard.press('Escape');
		await expect(map).toHaveCount(0);
		// 地圖不會用掉
		await expect(slot(page, 0).locator('img')).toHaveCount(1);
	});

	test('附魔書：選另一個物品幫它附魔', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s enchanted_book');
		await run(page, 'give @s redstone 5');
		await slot(page, 0).click();
		await slot(page, 0).click();
		await expect(lastChat(page)).toContainText('選一個要附魔的物品');
		await slot(page, 1).click();
		await expect(slot(page, 1).locator('.glint')).toHaveCount(1);
		await expect(lastChat(page)).toContainText('紅石粉 附魔了');
		await expect(slot(page, 0).locator('img')).toHaveCount(0);
	});

	test('經驗瓶：丟出去碎掉，噴出經驗球', async ({ page }) => {
		await page.goto('/');
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.evaluate(() =>
			localStorage.setItem('inventory', JSON.stringify([{ item: 'experience_bottle', count: 2 }])),
		);
		await page.reload();
		await slot(page, 0).click();
		await expect(page.locator('.xp-orb').first()).toBeAttached({ timeout: 3000 });
		// 經驗球染成黃綠色，不是灰階的原圖
		await expect(page.locator('.xp-orb').first()).toHaveCSS('background-image', /data:image\/png/);
		await expect(lastChat(page)).toHaveText(/獲得了 \d+ 點經驗/, { timeout: 8000 });
		await expect(slot(page, 0).locator('.count')).toHaveCount(0);
	});
});

test.describe('藏寶圖與寶藏', () => {
	test('附魔地圖：解鎖隱藏進度，地圖多一個 X，傳送到寶箱拿戰利品', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s enchanted_book');
		await run(page, 'give @s map');
		await slot(page, 0).click();
		await slot(page, 0).click();
		await slot(page, 1).click();
		await expect(slot(page, 1).locator('.glint')).toHaveCount(1);
		expect(await page.evaluate(() => localStorage.getItem('advancements'))).toContain('treasure-map');

		await slot(page, 1).click();
		const treasure = page.locator('dialog.site-map a[href="/treasure/"]');
		await expect(treasure).toBeVisible();
		await treasure.click();
		await expect(page).toHaveURL(/\/treasure\/$/);

		const chest = page.locator('[data-chest-slot]:not(:disabled)');
		await expect(chest).toHaveCount(7);
		await page.locator('[data-chest-slot="13"]').click();
		await expect(chest).toHaveCount(6);
		expect(await page.evaluate(() => localStorage.getItem('inventory'))).toContain('heart_of_the_sea');

		// 拿過的不會再出現
		await page.reload();
		await expect(chest).toHaveCount(6);
	});

	test('沒附魔的地圖沒有寶藏地點', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s map');
		await slot(page, 0).click();
		await expect(page.locator('dialog.site-map a')).toHaveCount(6);
	});

	test('背包有不死圖騰時 /kill 不會死，圖騰用掉', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s totem_of_undying');
		await run(page, 'kill');
		await expect(lastChat(page)).toHaveText('訪客 被不死圖騰救了一命！');
		await page.waitForTimeout(1000);
		await expect(page).toHaveURL(/\/$/);
		expect(await page.evaluate(() => localStorage.getItem('inventory'))).not.toContain('totem');
	});
});

test('不死圖騰的動畫播完就消失，不會停在畫面中央', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => localStorage.setItem('inventory', JSON.stringify([{ item: 'totem_of_undying', count: 1 }])));
	await page.reload();
	await run(page, 'kill');
	const totem = page.locator('.totem-pop');
	await expect(totem).toBeAttached();
	// 40 刻 = 2 秒
	await expect(totem).toHaveCount(0, { timeout: 2600 });
});

test.describe('觸控裝置', () => {
	test.use({ hasTouch: true });

	test('點一下格子：選取並顯示物品說明，再點一下才使用', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s cake');
		await run(page, 'give @s ender_pearl');
		// 先選別格，點珍珠那格才是「選取」而不是「使用」
		await page.keyboard.press('5');
		await slot(page, 1).tap();
		const tooltip = page.locator('[data-mc-tooltip]');
		await expect(tooltip).toBeVisible();
		await expect(tooltip).toContainText('終界珍珠');
		await expect(tooltip).toContainText('傳送到隨機頁面');
		// 提示框在格子上方，手指不會擋住
		const [tip, cell] = await Promise.all([tooltip.boundingBox(), slot(page, 1).boundingBox()]);
		expect(tip && cell && tip.y + tip.height <= cell.y).toBeTruthy();
		await expect(tooltip).toBeHidden({ timeout: 5000 });
	});
});

/** 用 CDP 模擬手指按住 ms 毫秒再放開（Playwright 的 touchscreen 只有 tap） */
async function touchHold(page: Page, x: number, y: number, ms: number): Promise<void> {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
	await page.waitForTimeout(ms);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('觸控挖礦', () => {
	test.use({ hasTouch: true });

	test('拿鑽石鎬長按按鈕：挖掉它，不選取文字、不換頁', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s diamond_pickaxe');
		const banner = page.locator('a.banner[href="/about/"]');
		const box = await banner.boundingBox();
		if (!box) throw new Error('找不到按鈕');
		await touchHold(page, box.x + box.width / 2, box.y + box.height / 2, 1600);
		await expect(banner).toHaveCSS('visibility', 'hidden');
		expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
		await page.waitForTimeout(300);
		await expect(page).toHaveURL(/\/$/);
	});

	test('拿鑽石鎬短按按鈕：照常換頁', async ({ page }) => {
		await page.goto('/');
		await run(page, 'give @s diamond_pickaxe');
		const banner = page.locator('a.banner[href="/about/"]');
		const box = await banner.boundingBox();
		if (!box) throw new Error('找不到按鈕');
		await touchHold(page, box.x + box.width / 2, box.y + box.height / 2, 50);
		await expect(page).toHaveURL(/\/about\/$/);
	});
});

test.describe('傾斜手機看天空', () => {
	test('陀螺儀角度改變時天空跟著平移', async ({ page }) => {
		await page.goto('/');
		const tiltAfterTurning = () =>
			page.evaluate(async () => {
				const fire = (beta: number, gamma: number) =>
					window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }));
				fire(40, 0);
				fire(40, 20);
				await new Promise((resolve) => setTimeout(resolve, 100));
				const sky = document.querySelector('[data-sky]') as HTMLElement;
				return Number.parseFloat(getComputedStyle(sky).getPropertyValue('--tilt-x'));
			});
		await expect.poll(tiltAfterTurning).toBeLessThan(-5);
	});

	test('減少動態效果時不動', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await page.mouse.click(5, 5);
		await page.evaluate(() => {
			window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 40, gamma: 0 }));
			window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 40, gamma: 20 }));
		});
		await page.waitForTimeout(300);
		const value = await page.locator('[data-sky]').evaluate((el) => getComputedStyle(el).getPropertyValue('--tilt-x').trim());
		expect(value).toBe('0px');
	});
});

test.describe('新手禮包', () => {
	test.beforeEach(async ({ page }) => {
		// 這組測試要看到禮包：不讓共用設定把它標成打開過
		await page.addInitScript(() => {
			sessionStorage.setItem('keep-starter-kit', '1');
			if (!sessionStorage.getItem('kit-reset')) {
				localStorage.removeItem('starter-kit');
				sessionStorage.setItem('kit-reset', '1');
			}
		});
	});

	test('第一次來出現禮包，點開後物品進物品欄，之後不再出現', async ({ page }) => {
		await page.goto('/');
		const kit = page.locator('[data-starter-kit]');
		await expect(kit).toBeVisible();
		await expect(kit).toContainText('新手禮包');
		await kit.locator('[data-kit-open]').click();
		await expect(kit).toHaveCount(0);
		await expect(slot(page, 0)).toHaveAttribute('data-tooltip', /地圖/);
		await expect(slot(page, 4)).toHaveAttribute('data-tooltip', /命名牌/);
		await expect(page.locator('[data-chat-log] li').last()).toContainText('新手禮包');
		await page.goto('/about/');
		await expect(page.locator('[data-hotbar]')).toHaveClass(/visible/);
		await expect(kit).toHaveCount(0);
	});

	test('沒點開就換頁，禮包還在', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('[data-starter-kit]')).toBeVisible();
		await page.goto('/about/');
		await expect(page.locator('[data-starter-kit]')).toBeVisible();
	});

	test('按關閉就收掉禮包，不給物品，之後不再出現', async ({ page }) => {
		await page.goto('/');
		const kit = page.locator('[data-starter-kit]');
		await kit.getByRole('button', { name: '不用了，關閉新手禮包' }).click();
		await expect(kit).toHaveCount(0);
		await expect(page.locator('[data-hotbar]')).not.toHaveClass(/visible/);
		await page.goto('/about/');
		await expect(page.locator('[data-music-toggle]')).toBeVisible();
		await expect(kit).toHaveCount(0);
	});
});

test.describe('物品欄閒置隱藏', () => {
	test('一段時間沒操作就淡出，動一下就回來', async ({ page }) => {
		await page.clock.install();
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await run(page, 'give @s diamond');
		const hotbar = page.locator('[data-hotbar]');
		await expect(hotbar).toHaveClass(/visible/);
		await expect(hotbar).not.toHaveClass(/idle/);
		await page.clock.fastForward(11_000);
		await expect(hotbar).toHaveClass(/idle/);
		await page.mouse.move(200, 200);
		await expect(hotbar).not.toHaveClass(/idle/);
	});
});
