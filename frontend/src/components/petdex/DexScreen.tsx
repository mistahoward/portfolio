import { useEffect, useRef, useState } from "preact/hooks";
import { FaPaw } from "react-icons/fa";
import { Pet } from "../../types/pet-manager.types";
import { formatDexNumber } from "../../utils/petdex";

interface DexScreenProps {
	pet: Pet | null;
	isMemorial: boolean;
	showPhoto: boolean;
	onTogglePhoto: () => void;
	/** The pet's photos, main one first. */
	photos: string[];
	photoIndex: number;
	onStepPhoto: (direction: number) => void;
	/** Read to screen readers after a photo change. */
	photoNews: string;
	/** Bump to replay the screen wipe (category change). */
	wipeKey: number;
	/** Bump to replay the camera flash (photo on). */
	snapKey: number;
}

type PhotoState = "loading" | "ready" | "missing";

/** How far a finger has to travel sideways to count as a swipe. */
const SWIPE_PX = 40;

/** The left-hand screen: the selected pet's sprite (or photos), name plate, number and level. */
export const DexScreen = ({
	pet,
	isMemorial,
	showPhoto,
	onTogglePhoto,
	photos,
	photoIndex,
	onStepPhoto,
	photoNews,
	wipeKey,
	snapKey,
}: DexScreenProps) => {
	// Remember which URL loaded or failed rather than resetting on every toggle: a cached photo can fire
	// onLoad before a reset effect runs, which left the screen stuck on "Loading photo".
	const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
	const [failedSrc, setFailedSrc] = useState<string | null>(null);
	const sprite = pet?.iconUrl;
	const photo: string | undefined = photos[photoIndex];
	const several = photos.length > 1;
	const photoState: PhotoState = !photo || failedSrc === photo ? "missing" : loadedSrc === photo ? "ready" : "loading";
	const nextPhoto = several ? photos[(photoIndex + 1) % photos.length] : undefined;
	const altText = several ? `${pet?.name}, photo ${photoIndex + 1} of ${photos.length}` : `Photo of ${pet?.name}`;
	const swipeStart = useRef<{ x: number; y: number } | null>(null);

	// Only the shown photo loads; once it has, fetch the one after it.
	useEffect(() => {
		if (showPhoto && nextPhoto && photoState !== "loading") new Image().src = nextPhoto;
	}, [showPhoto, nextPhoto, photoState]);

	const endSwipe = (event: PointerEvent) => {
		const start = swipeStart.current;
		swipeStart.current = null;
		if (!start || !several) return;
		const dx = event.clientX - start.x;
		const sideways = Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(event.clientY - start.y) * 1.5;
		if (sideways) onStepPhoto(dx < 0 ? 1 : -1);
	};

	return (
		<div className="pd-bezel">
			<span className="visually-hidden" aria-live="polite">
				{photoNews}
			</span>
			<div className="pd-bezel-top">
				<div className="pd-bezel-dots" aria-hidden="true">
					<i />
					<i />
				</div>
				<button
					type="button"
					className="pd-snap"
					aria-pressed={showPhoto}
					onClick={onTogglePhoto}
					disabled={!showPhoto && !photos.length}
				>
					{showPhoto ? "Sprite" : "Photo"}
				</button>
			</div>
			<div className={`pd-lcd${showPhoto ? " is-photo" : ""}`}>
				{wipeKey > 0 && <span key={`wipe-${wipeKey}`} className="pd-wipe" aria-hidden="true" />}
				{snapKey > 0 && <span key={`snap-${snapKey}`} className="pd-flash" aria-hidden="true" />}
				{pet ? (
					<>
						<div className="pd-lcd-top">
							<span className="pd-tag">{isMemorial ? "In memory" : pet.species === "dog" ? "Canine" : "Feline"}</span>
							<span>No. {formatDexNumber(pet)}</span>
						</div>
						<div className="pd-sprite-wrap">
							<div className="pd-sprite-box">
								{isMemorial && <span className="pd-halo" aria-hidden="true" />}
								{sprite ? (
									<img className="pd-sprite" src={sprite} alt={`${pet.name} sprite`} />
								) : (
									<span className="pd-sprite-missing" aria-hidden="true">
										<FaPaw />
									</span>
								)}
							</div>
						</div>
						{showPhoto && (
							<div className={`pd-photo is-${photoState}${several ? " has-several" : ""}`}>
								<div
									className="pd-photo-frame"
									onPointerDown={event => (swipeStart.current = { x: event.clientX, y: event.clientY })}
									onPointerUp={endSwipe}
									onPointerCancel={() => (swipeStart.current = null)}
								>
									{photo && (
										<img
											key={photo}
											src={photo}
											alt={altText}
											draggable={false}
											onLoad={() => setLoadedSrc(photo)}
											onError={() => setFailedSrc(photo)}
										/>
									)}
									{photoState !== "ready" && (
										<span className="pd-photo-msg">
											{photoState === "loading" ? "Loading photo" : several ? "Photo unavailable" : "No photo yet"}
										</span>
									)}
								</div>
								{several && (
									<div className="pd-photo-nav" role="group" aria-label="Photos">
										<button type="button" aria-label="Previous photo" onClick={() => onStepPhoto(-1)}>
											◀
										</button>
										<span aria-hidden="true">
											{photoIndex + 1}/{photos.length}
										</span>
										<button type="button" aria-label="Next photo" onClick={() => onStepPhoto(1)}>
											▶
										</button>
									</div>
								)}
							</div>
						)}
						<div className="pd-plate" aria-live="polite">
							<h3 className="pd-name" style={{ "--pd-len": String(pet.name.length) } as Record<string, string>}>
								{pet.name}
							</h3>
							<p className="pd-nick">{pet.nickname ? `“${pet.nickname}”` : ""}</p>
						</div>
						<div className="pd-lcd-bottom">
							<span>
								{isMemorial ? "Max Lv." : "Lv."} {pet.age ?? "??"}
							</span>
							<span title={pet.breed}>{pet.breed}</span>
						</div>
					</>
				) : (
					<p className="pd-lcd-empty">{isMemorial ? "No pets on the Rainbow Bridge." : "No pets here yet."}</p>
				)}
			</div>
		</div>
	);
};
