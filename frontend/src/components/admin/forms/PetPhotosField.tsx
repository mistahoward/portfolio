import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { PetPhoto, PetPhotosFieldProps } from "../../../types/pet-manager.types";

/** The main photo plus the 12 additional ones the API accepts. */
export const MAX_PHOTOS = 13;

type Action = "earlier" | "later" | "main" | "remove";

/** The admin form's photos: pick several at once, then reorder, remove or choose the main one. */
export const PetPhotosField = ({ photos, processing, saving, message, onPick, onChange }: PetPhotosFieldProps) => {
	const root = useRef<HTMLDivElement>(null);
	// Where focus goes after the list redraws, since moving or removing a photo moves its buttons.
	const pendingFocus = useRef<{ key: string; action: Action } | null>(null);
	const [news, setNews] = useState("");

	useLayoutEffect(() => {
		const target = pendingFocus.current;
		if (!target) return;
		pendingFocus.current = null;
		const actions = [target.action, "earlier", "later", "remove"];
		const button = actions
			.map(action =>
				root.current?.querySelector<HTMLButtonElement>(
					`[data-photo="${target.key}"] [data-action="${action}"]:not(:disabled)`
				)
			)
			.find(Boolean);
		(button ?? root.current?.querySelector<HTMLInputElement>("input[type=file]"))?.focus();
	}, [photos]);

	const move = (photo: PetPhoto, to: number, action: Action) => {
		const next = photos.filter(item => item.key !== photo.key);
		next.splice(to, 0, photo);
		pendingFocus.current = { key: photo.key, action };
		setNews(`Photo moved to position ${to + 1} of ${next.length}`);
		onChange(next);
	};

	const remove = (index: number) => {
		const next = photos.filter((_, i) => i !== index);
		pendingFocus.current = { key: next[Math.min(index, next.length - 1)]?.key ?? "", action: "remove" };
		setNews(`Photo ${index + 1} removed, ${next.length} left`);
		onChange(next);
	};

	const pick = (event: Event) => {
		const input = event.target as HTMLInputElement;
		const files = Array.from(input.files ?? []);
		// Cleared so picking the same file again still counts as a change.
		input.value = "";
		if (files.length) onPick(files);
	};

	return (
		<div className="mb-3 pet-photos" ref={root}>
			<label className="form-label" htmlFor="pet-image-upload">
				Pet Photos
			</label>
			<input
				type="file"
				accept="image/*"
				multiple
				onChange={pick}
				className="form-control"
				id="pet-image-upload"
				disabled={processing || saving || photos.length >= MAX_PHOTOS}
			/>
			<small className="d-block text-muted mt-1">
				The first photo is the main one. Up to {MAX_PHOTOS}; location and other metadata are removed before upload.
			</small>
			{processing && <small className="d-block text-muted">Preparing photos…</small>}
			{message && (
				<div className="alert alert-warning py-2 px-3 mt-2 mb-0" role="alert">
					{message}
				</div>
			)}
			<span className="visually-hidden" aria-live="polite">
				{news}
			</span>

			{photos.length > 0 && (
				<ul className="pet-photos-list">
					{photos.map((photo, index) => (
						<li key={photo.key} data-photo={photo.key} className={photo.failed ? "is-failed" : ""}>
							<img src={photo.src} alt={`Preview of photo ${index + 1}`} />
							<div className="small">
								<strong>{index === 0 ? "Main photo" : `Photo ${index + 1}`}</strong>
								{photo.failed ? (
									<span className="text-danger"> · upload failed</span>
								) : (
									photo.file && (
										<span className="text-muted"> · {Math.max(1, Math.round(photo.file.size / 1024))} KB, new</span>
									)
								)}
							</div>
							<div className="pet-photos-actions">
								<button
									type="button"
									className="btn btn-outline-secondary"
									data-action="earlier"
									aria-label={`Move photo ${index + 1} earlier`}
									disabled={saving || index === 0}
									onClick={() => move(photo, index - 1, "earlier")}
								>
									◀
								</button>
								<button
									type="button"
									className="btn btn-outline-secondary"
									data-action="later"
									aria-label={`Move photo ${index + 1} later`}
									disabled={saving || index === photos.length - 1}
									onClick={() => move(photo, index + 1, "later")}
								>
									▶
								</button>
								<button
									type="button"
									className="btn btn-outline-secondary is-wide"
									data-action="main"
									aria-label={`Make photo ${index + 1} the main photo`}
									disabled={saving || index === 0}
									onClick={() => move(photo, 0, "later")}
								>
									Make main
								</button>
								<button
									type="button"
									className="btn btn-outline-danger is-wide"
									data-action="remove"
									aria-label={`Remove photo ${index + 1}`}
									disabled={saving}
									onClick={() => remove(index)}
								>
									Remove
								</button>
							</div>
						</li>
					))}
				</ul>
			)}
		</div>
	);
};
