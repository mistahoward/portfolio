/** Longest side, in pixels, of a pet photo after it's prepared. */
export const PHOTO_MAX_EDGE = 1600;
/** JPEG quality used when a pet photo is re-encoded. */
export const PHOTO_QUALITY = 0.82;

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
	new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));

/**
 * Prepares a photo for upload: always re-encoded as JPEG, which drops its EXIF metadata (location
 * included), at most PHOTO_MAX_EDGE px on its longest side. Phone photos keep their rotation.
 * Throws when the file can't be decoded or re-encoded, so the original never gets uploaded.
 * Only for photos: resampling would blur pixel-art icons.
 */
export const preparePhoto = async (file: File): Promise<File> => {
	const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
	try {
		const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("No canvas to prepare the photo with");

		// JPEG has no transparency, so a see-through PNG gets white behind it instead of black.
		ctx.fillStyle = "#fff";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.imageSmoothingQuality = "high";
		ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

		const blob = await canvasToBlob(canvas, "image/jpeg", PHOTO_QUALITY);
		if (!blob) throw new Error("Couldn't re-encode the photo");

		const baseName = file.name.replace(/\.[^.]*$/, "") || "photo";
		return new File([blob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
	} finally {
		bitmap.close();
	}
};
