import { test, expect, type Locator, type Page } from "@playwright/test";

const HOST = "http://pet-photos.test";

/** A made-up photo name; uploaded ones end in .full.jpg and have a thumbnail beside them. */
const photo = (pet: string, n: number) => `${HOST}/${pet}-${n}.full.jpg`;

const makePet = (id: number, name: string, photos: string[]) => ({
	id,
	dexId: `#${String(id).padStart(3, "0")}`,
	name,
	species: "dog",
	breed: "Test Terrier",
	age: 3,
	imageUrl: photos[0],
	additionalPhotos: photos.slice(1),
	isMemorial: false,
});

const many = (pet: string, count: number) => Array.from({ length: count }, (_, i) => photo(pet, i + 1));

const PETS = [
	makePet(1, "Solo", many("solo", 1)),
	makePet(2, "Pair", many("pair", 2)),
	makePet(3, "Quint", many("quint", 5)),
	makePet(4, "Heap", many("heap", 13)),
	// Uploaded before thumbnails existed.
	makePet(5, "Elder", [`${HOST}/elder-1.jpg`, `${HOST}/elder-2.jpg`]),
];

const PICTURE =
	'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#357"/></svg>';

/** Serves the made-up pets and pictures, and records which picture files were asked for. */
const openDex = async (page: Page, { width = 1280, height = 800, delay = 0 } = {}) => {
	const requested: string[] = [];
	await page.setViewportSize({ width, height });
	await page.route(/\/api\/pets(\?.*)?$/, route => route.fulfill({ json: PETS }));
	await page.route(`${HOST}/**`, async route => {
		const file = route.request().url().slice(HOST.length + 1);
		requested.push(file);
		if (delay && !file.endsWith(".thumb.jpg")) await new Promise(resolve => setTimeout(resolve, delay));
		await route.fulfill({ contentType: "image/svg+xml", body: PICTURE });
	});
	await page.goto("/");
	await page.locator(".pd-device").scrollIntoViewIfNeeded();
	return requested;
};

const dex = (page: Page) => page.locator(".pd-device");
const pick = (page: Page, name: string) => dex(page).locator(`.pd-tile[title="${name}"]`).click();
const snap = (page: Page) => dex(page).locator(".pd-snap");
const strip = (page: Page) => dex(page).locator(".pd-strip");
const thumb = (page: Page, n: number, of: number) => strip(page).getByRole("button", { name: `Photo ${n} of ${of}` });
const shown = (page: Page) => dex(page).locator(".pd-photo-frame img");
const height = async (target: Locator) => (await target.boundingBox())!.height;

test.describe("Pet Dex photos", () => {
	test("a pet with one photo has a Photo button and no thumbnail row", async ({ page }) => {
		await openDex(page);
		await expect(snap(page)).toHaveText("Photo");
		await expect(strip(page)).toHaveCount(0);
		await snap(page).click();
		await expect(shown(page)).toHaveAttribute("alt", "Photo of Solo");
		await expect(dex(page).locator(".pd-photo-count")).toHaveCount(0);
	});

	for (const [name, count] of [
		["Pair", 2],
		["Quint", 5],
		["Heap", 13],
	] as const) {
		test(`tapping a thumbnail on the sprite screen opens that photo (${count} photos)`, async ({ page }) => {
			await openDex(page);
			await pick(page, name);
			await expect(snap(page)).toHaveText(`Photos${count}`);
			await expect(strip(page).getByRole("button")).toHaveCount(count);
			await thumb(page, count, count).click();
			await expect(shown(page)).toHaveAttribute("alt", `${name}, photo ${count} of ${count}`);
			await expect(dex(page).locator(".pd-photo-count")).toHaveText(`${count}/${count}`);
			await expect(thumb(page, count, count)).toHaveAttribute("aria-current", "true");
			await expect(strip(page).locator("[aria-current]")).toHaveCount(1);
			await expect(thumb(page, count, count)).toBeInViewport();
			await expect(snap(page)).toHaveText("Sprite");
		});
	}

	test("selecting a pet loads its thumbnails, not its photos", async ({ page }) => {
		const requested = await openDex(page);
		await pick(page, "Quint");
		await expect.poll(() => requested.filter(file => file.startsWith("quint-")).length).toBe(5);
		expect(requested.filter(file => !file.endsWith(".thumb.jpg"))).toEqual([]);
		await thumb(page, 3, 5).click();
		await expect.poll(() => requested.includes("quint-3.full.jpg")).toBe(true);
		// The shown photo, then the one after it.
		await expect.poll(() => requested.filter(file => file.endsWith(".full.jpg")).sort()).toEqual(["quint-3.full.jpg", "quint-4.full.jpg"]);
	});

	test("photos without thumbnails show numbers and load only when opened", async ({ page }) => {
		const requested = await openDex(page);
		await pick(page, "Elder");
		await expect(strip(page).getByRole("button")).toHaveText(["1", "2"]);
		await expect(strip(page).locator("img")).toHaveCount(0);
		expect(requested).toEqual([]);
		await thumb(page, 2, 2).click();
		await expect(shown(page)).toHaveAttribute("src", `${HOST}/elder-2.jpg`);
	});

	test("arrow keys and the d-pad go through photos; the page tabs keep their arrows", async ({ page }) => {
		await openDex(page);
		await pick(page, "Quint");
		await thumb(page, 1, 5).click();
		await page.keyboard.press("ArrowRight");
		await expect(thumb(page, 2, 5)).toHaveAttribute("aria-current", "true");
		await expect(thumb(page, 2, 5)).toBeFocused();
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await expect(thumb(page, 5, 5)).toBeFocused();
		await dex(page).getByRole("button", { name: "Next photo" }).click();
		await expect(shown(page)).toHaveAttribute("alt", "Quint, photo 1 of 5");
		await dex(page).getByRole("tab", { name: "Info" }).press("ArrowRight");
		await expect(dex(page).getByRole("tab", { name: "Story" })).toHaveAttribute("aria-selected", "true");
		await expect(shown(page)).toHaveAttribute("alt", "Quint, photo 1 of 5");
		await expect(dex(page).locator(".pd-hint")).toContainText("Sprite button");
		await snap(page).click();
		await expect(dex(page).locator(".pd-hint")).toContainText("Photos button");
		await expect(dex(page).getByRole("button", { name: "Next page" })).toBeVisible();
	});

	test("a slow photo says it is loading, and the thumbnails still work", async ({ page }) => {
		await openDex(page, { delay: 1500 });
		await pick(page, "Quint");
		await thumb(page, 2, 5).click();
		await expect(dex(page).locator(".pd-photo-msg")).toHaveText("Loading photo");
		await thumb(page, 4, 5).click();
		await expect(thumb(page, 4, 5)).toHaveAttribute("aria-current", "true");
		await expect(dex(page).locator(".pd-photo.is-ready")).toBeVisible();
		await expect(shown(page)).toHaveAttribute("alt", "Quint, photo 4 of 5");
	});

	test("changing to a one-photo pet drops the row and keeps the keyboard on the dex", async ({ page }) => {
		await openDex(page);
		await pick(page, "Pair");
		await thumb(page, 2, 2).click();
		await thumb(page, 2, 2).focus();
		await page.keyboard.press("ArrowUp");
		await expect(strip(page)).toHaveCount(0);
		await expect(snap(page)).toBeFocused();
		await expect(shown(page)).toHaveAttribute("alt", "Photo of Solo");
	});

	test("swiping the photo steps through it", async ({ page }) => {
		await openDex(page, { width: 390, height: 844 });
		await pick(page, "Quint");
		await thumb(page, 1, 5).click();
		await expect(dex(page).locator(".pd-photo.is-ready")).toBeVisible();
		const box = (await dex(page).locator(".pd-photo-frame").boundingBox())!;
		const y = box.y + box.height / 2;
		await page.mouse.move(box.x + box.width * 0.8, y);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width * 0.2, y, { steps: 4 });
		await page.mouse.up();
		await expect(shown(page)).toHaveAttribute("alt", "Quint, photo 2 of 5");
	});

	for (const width of [320, 390, 1280]) {
		test(`the screen keeps its height between pets and fits at ${width}px`, async ({ page }) => {
			await openDex(page, { width, height: 800 });
			const lcd = dex(page).locator(".pd-lcd");
			for (const view of ["sprite", "photo"]) {
				await pick(page, "Solo");
				if (view === "photo") await snap(page).click();
				const alone = await height(lcd);
				for (const name of ["Pair", "Heap"]) {
					await pick(page, name);
					expect(Math.abs((await height(lcd)) - alone), `${name}, ${view} view`).toBeLessThanOrEqual(2);
				}
				const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
				expect(overflow).toBeLessThanOrEqual(0);
			}
			const target = (await thumb(page, 1, 13).boundingBox())!;
			expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
			expect(await height(snap(page))).toBeGreaterThanOrEqual(32);
		});
	}
});

/** How far from its middle a control still takes the tap, side to side and top to bottom. */
const hitArea = (target: Locator) =>
	target.evaluate(el => {
		el.scrollIntoView({ block: "center", behavior: "instant" });
		const box = el.getBoundingClientRect();
		const reach = (dx: number, dy: number) => {
			let d = 0;
			const x = box.x + box.width / 2;
			const y = box.y + box.height / 2;
			while (d < 80 && el.contains(document.elementFromPoint(x + dx * (d + 0.5), y + dy * (d + 0.5)))) d += 0.5;
			return d;
		};
		return { width: reach(-1, 0) + reach(1, 0), height: reach(0, -1) + reach(0, 1) };
	});

test.describe("Pet Dex on small phones", () => {
	// Long names made of wide letters, with a nickname and breed that need more than one line.
	const LONG = ["Wimbledown", "Mumbleton", "Wombat"].map((name, i) => ({
		...makePet(i + 1, name, many("quint", 5)),
		nickname: "Sir Wobbles of the Long Hallway",
		breed: "Domestic Longhair (Extremely Fluffy Variety)",
	}));

	const openPhone = async (page: Page, width: number, pets: object[]) => {
		await openDex(page, { width });
		await page.route(/\/api\/pets(\?.*)?$/, route => route.fulfill({ json: pets }));
		await page.reload();
		await page.locator(".pd-device").scrollIntoViewIfNeeded();
		await page.addStyleTag({ content: "nav { visibility: hidden !important; }" });
		await page.evaluate(() => document.fonts.ready);
	};

	for (const width of [320, 360, 390]) {
		test(`names, nicknames and breeds are never cut off at ${width}px`, async ({ page }) => {
			await openPhone(page, width, LONG);
			for (const { name } of LONG) {
				await pick(page, name);
				await expect(dex(page).locator(".pd-name")).toHaveText(name);
				for (const selector of [".pd-name", ".pd-nick", ".pd-lcd-bottom span:last-child"]) {
					const cut = await dex(page)
						.locator(selector)
						.evaluate(el => el.scrollWidth > el.clientWidth || getComputedStyle(el).textOverflow === "ellipsis");
					expect(cut, `${name} ${selector}`).toBe(false);
				}
			}
		});

		test(`the dots never sit under the Photos button at ${width}px`, async ({ page }) => {
			await openPhone(page, width, LONG);
			const dots = dex(page).locator(".pd-bezel-dots");
			if (width === 320) await expect(dots).toBeHidden();
			else {
				const [left, button] = [(await dots.boundingBox())!, (await snap(page).boundingBox())!];
				expect(left.x + left.width).toBeLessThan(button.x);
			}
		});
	}

	for (const width of [320, 390]) {
		test(`the screen button and the lens take a tap over 44px at ${width}px`, async ({ page }) => {
			await openPhone(page, width, PETS);
			const lens = dex(page).locator(".pd-lens");
			// "Photo", "Photos 5" and "Sprite" are different widths.
			for (const [name, label] of [["Solo", "Photo"], ["Quint", "Photos5"], ["Quint", "Sprite"]]) {
				await pick(page, name);
				if (label === "Sprite") await snap(page).click();
				await expect(snap(page)).toHaveText(label);
				for (const target of [snap(page), lens]) {
					const { width: across, height: down } = await hitArea(target);
					expect(Math.min(across, down), label).toBeGreaterThanOrEqual(44);
				}
			}
		});
	}

	test("five thumbnails fit side by side at 320px; more leave one part showing", async ({ page }) => {
		await openPhone(page, 320, PETS);
		await pick(page, "Quint");
		expect(await strip(page).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
		await pick(page, "Heap");
		const edge = (await strip(page).boundingBox())!;
		const boxes = await Promise.all((await strip(page).getByRole("button").all()).map(button => button.boundingBox()));
		const cut = boxes.filter(box => box!.x < edge.x + edge.width - 8 && box!.x + box!.width > edge.x + edge.width + 8);
		expect(cut).toHaveLength(1);
	});
});
