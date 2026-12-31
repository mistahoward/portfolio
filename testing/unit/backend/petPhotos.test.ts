import { describe, it, expect } from "@jest/globals";
import { MAX_ADDITIONAL_PHOTOS, parsePhotos, photoKeys, readPhotosInput, withPhotos } from "@backend/utils/petPhotos";

const A = "https://images.example.test/a.jpg";
const B = "http://images.example.test/b.jpg";
const many = (count: number) => Array.from({ length: count }, (_, i) => `https://images.example.test/${i}.jpg`);

describe("Stored pet photos", () => {
	it("reads a JSON array of URLs, in order", () => {
		expect(parsePhotos(JSON.stringify([B, A]))).toEqual([B, A]);
	});

	it.each([null, undefined, "", "   ", "not json", '["unterminated', "{}", '"https://x.test/a.jpg"', "42", "null", 7])(
		"is an empty list for %p",
		stored => {
			expect(parsePhotos(stored)).toEqual([]);
		}
	);

	it("drops entries that aren't http(s) URLs", () => {
		const stored = JSON.stringify([A, "javascript:alert(1)", "data:image/png;base64,AA", "/a.jpg", "", 3, null, B]);
		expect(parsePhotos(stored)).toEqual([A, B]);
	});

	it("keeps no more than the cap", () => {
		expect(parsePhotos(JSON.stringify(many(MAX_ADDITIONAL_PHOTOS + 5)))).toHaveLength(MAX_ADDITIONAL_PHOTOS);
	});

	it("puts an array on the pet row", () => {
		expect(withPhotos({ id: 1, additionalPhotos: "nonsense" })).toEqual({ id: 1, additionalPhotos: [] });
		expect(withPhotos({ id: 2, additionalPhotos: JSON.stringify([A]) })).toEqual({ id: 2, additionalPhotos: [A] });
	});
});

describe("Pet photos in a create or update request", () => {
	it("leaves stored photos alone when the field is left out", () => {
		expect(readPhotosInput(undefined)).toEqual({});
		expect(readPhotosInput(undefined).value).toBeUndefined();
	});

	it("clears them for null or an empty array", () => {
		expect(readPhotosInput(null)).toEqual({ value: null });
		expect(readPhotosInput([])).toEqual({ value: null });
	});

	it("stores a valid list as JSON", () => {
		expect(readPhotosInput([A, B])).toEqual({ value: JSON.stringify([A, B]) });
		expect(readPhotosInput(many(MAX_ADDITIONAL_PHOTOS)).error).toBeUndefined();
	});

	it.each([
		["a string", A],
		["JSON text", JSON.stringify([A])],
		["an object", { 0: A }],
		["a number", 1],
		["too many", many(MAX_ADDITIONAL_PHOTOS + 1)],
		["a non-string entry", [A, 5]],
		["a javascript: URL", ["javascript:alert(1)"]],
		["a relative path", ["/photo.jpg"]],
		["a very long URL", [`https://x.test/${"a".repeat(3000)}`]],
	])("rejects %s", (_, input) => {
		const result = readPhotosInput(input);
		expect(result.error).toBeTruthy();
		expect(result.value).toBeUndefined();
	});
});

describe("Bucket names for an upload", () => {
	it("pairs a photo with its thumbnail by name", () => {
		expect(photoKeys("pet-1-abc", "jpg", true)).toEqual({ photo: "pet-1-abc.full.jpg", thumb: "pet-1-abc.thumb.jpg" });
	});

	it("keeps the old name for a photo sent without one", () => {
		expect(photoKeys("pet-1-abc", "png", false)).toEqual({ photo: "pet-1-abc.png", thumb: null });
	});
});
