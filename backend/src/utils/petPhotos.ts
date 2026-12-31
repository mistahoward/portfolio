// A pet's photos: `image_url` is the main one, and `additional_photos` is a JSON array of the rest,
// in order.

export const MAX_ADDITIONAL_PHOTOS = 12;
const MAX_URL_LENGTH = 2048;

export const MAX_THUMB_BYTES = 100 * 1024;

/**
 * The bucket names for an uploaded photo. One sent with a thumbnail is `<base>.full.jpg`, with the
 * thumbnail at `<base>.thumb.jpg`: the site works out the thumbnail's address from that name.
 */
export const photoKeys = (base: string, extension: string, hasThumb: boolean) => {
	if (hasThumb) return { photo: `${base}.full.jpg`, thumb: `${base}.thumb.jpg` };
	return { photo: `${base}.${extension}`, thumb: null };
};

const isPhotoUrl = (value: unknown): value is string => {
	if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return false;
	try {
		const { protocol } = new URL(value);
		return protocol === 'http:' || protocol === 'https:';
	} catch {
		return false;
	}
};

/** Reads the stored column. Never throws: null, empty or malformed text is no extra photos. */
export const parsePhotos = (stored: unknown): string[] => {
	if (typeof stored !== 'string') return [];
	try {
		const parsed: unknown = JSON.parse(stored);
		return Array.isArray(parsed) ? parsed.filter(isPhotoUrl).slice(0, MAX_ADDITIONAL_PHOTOS) : [];
	} catch {
		return [];
	}
};

/** A pet row as the API returns it, with the extra photos as an array. */
export const withPhotos = <T extends { additionalPhotos?: string | null }>(pet: T) => ({
	...pet,
	additionalPhotos: parsePhotos(pet.additionalPhotos),
});

/**
 * Checks `additionalPhotos` from a create or update request. `value` is what to store:
 * undefined (field left out, so stored photos stay), null (none) or JSON text.
 */
export const readPhotosInput = (input: unknown): { value?: string | null; error?: string } => {
	if (input === undefined) return {};
	if (input === null) return { value: null };
	if (!Array.isArray(input)) return { error: 'additionalPhotos must be an array of URLs' };
	if (input.length > MAX_ADDITIONAL_PHOTOS) {
		return { error: `A pet can have at most ${MAX_ADDITIONAL_PHOTOS} additional photos` };
	}
	if (!input.every(isPhotoUrl)) return { error: 'Every additional photo must be an http or https URL' };
	return { value: input.length ? JSON.stringify(input) : null };
};
