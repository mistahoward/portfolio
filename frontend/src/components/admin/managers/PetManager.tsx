import { useState, useEffect, useRef } from "preact/hooks";
import { Pet, PetFormState, PetPhoto } from "../../../types/pet-manager.types";
import { fetchItems, createItem, updateItem, deleteItem, confirmDelete } from "../../../utils/crud";
import { ManagerLayout } from "../shared/ManagerLayout";
import { PetForm } from "../forms/PetForm";
import { MAX_PHOTOS } from "../forms/PetPhotosField";
import { apiRequestWithFormData } from "../../../utils/api";
import { makeThumbnail, preparePhoto } from "../../../utils/image";
import { petPhotos } from "../../../utils/petdex";

export const PetManager = () => {
	const [pets, setPets] = useState<Pet[]>([]);
	const [editingPet, setEditingPet] = useState<Pet | null>(null);
	const [isCreating, setIsCreating] = useState(false);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	const [formData, setFormData] = useState<PetFormState>({
		name: "",
		species: "",
		breed: "",
		age: "",
		color: "",
		personality: "",
		specialAbilities: "",
		favoriteFood: "",
		favoriteToy: "",
		originStory: "",
		description: "",
		dexId: "",
		imageUrl: "",
		iconUrl: "",
		stats: "",
		nickname: "",
		adoptedDate: "",
		isActive: true,
		isMemorial: false,
	});

	const [photos, setPhotos] = useState<PetPhoto[]>([]);
	const [photoMessage, setPhotoMessage] = useState("");
	const [imageProcessing, setImageProcessing] = useState(false);
	const [saving, setSaving] = useState(false);
	// Bumped whenever the form is reset, so slow work for a closed form can't touch the next one.
	const formVersion = useRef(0);
	const photoKey = useRef(0);
	const previews = useRef<string[]>([]);
	const [iconFile, setIconFile] = useState<File | null>(null);
	const [iconPreview, setIconPreview] = useState<string>("");

	const fetchPets = async () => {
		await fetchItems({
			endpoint: "/api/admin/pets",
			onSuccess: setPets,
			setError,
			setLoading,
		});
	};

	useEffect(() => {
		fetchPets();
	}, []);

	const resetPhotos = (pet?: Pet) => {
		formVersion.current++;
		previews.current.forEach(url => URL.revokeObjectURL(url));
		previews.current = [];
		setImageProcessing(false);
		setSaving(false);
		setPhotoMessage("");
		setPhotos(petPhotos(pet).map(url => ({ key: `photo-${++photoKey.current}`, src: url, url, file: null, name: url })));
	};

	const handleCreate = () => {
		setIsCreating(true);
		setEditingPet(null);
		setFormData({
			name: "",
			species: "",
			breed: "",
			age: "",
			color: "",
			personality: "",
			specialAbilities: "",
			favoriteFood: "",
			favoriteToy: "",
			originStory: "",
			description: "",
			dexId: "",
			imageUrl: "",
			iconUrl: "",
			stats: "",
			nickname: "",
			adoptedDate: "",
			isActive: true,
			isMemorial: false,
		});
		resetPhotos();
		setIconFile(null);
		setIconPreview("");
	};

	const handleEdit = (pet: Pet) => {
		setEditingPet(pet);
		setIsCreating(false);
		setFormData({
			name: pet.name,
			species: pet.species,
			breed: pet.breed || "",
			age: pet.age?.toString() || "",
			color: pet.color || "",
			personality: pet.personality || "",
			specialAbilities: pet.specialAbilities || "",
			favoriteFood: pet.favoriteFood || "",
			favoriteToy: pet.favoriteToy || "",
			originStory: pet.originStory || "",
			description: pet.description || "",
			dexId: pet.dexId || "",
			imageUrl: pet.imageUrl || "",
			iconUrl: pet.iconUrl || "",
			stats: pet.stats || "",
			nickname: pet.nickname || "",
			adoptedDate: pet.adoptedDate || "",
			isActive: pet.isActive,
			isMemorial: pet.isMemorial || false,
		});
		resetPhotos(pet);
		setIconFile(null);
		setIconPreview(pet.iconUrl || "");
	};

	const handleCancel = () => {
		setIsCreating(false);
		setEditingPet(null);
		setFormData({
			name: "",
			species: "",
			breed: "",
			age: "",
			color: "",
			personality: "",
			specialAbilities: "",
			favoriteFood: "",
			favoriteToy: "",
			originStory: "",
			description: "",
			dexId: "",
			imageUrl: "",
			iconUrl: "",
			stats: "",
			nickname: "",
			adoptedDate: "",
			isActive: true,
			isMemorial: false,
		});
		resetPhotos();
		setIconFile(null);
		setIconPreview("");
	};

	const handlePhotosPick = async (files: File[]) => {
		const version = formVersion.current;
		const room = MAX_PHOTOS - photos.length;
		const unreadable: string[] = [];
		setPhotoMessage("");
		setImageProcessing(true);
		// One at a time: decoding several phone photos at once takes a lot of memory.
		for (const file of files.slice(0, room)) {
			try {
				const prepared = await preparePhoto(file);
				const thumb = await makeThumbnail(prepared);
				if (version !== formVersion.current) return;
				const src = URL.createObjectURL(prepared);
				previews.current.push(src);
				const photo = { key: `photo-${++photoKey.current}`, src, url: null, file: prepared, thumb, name: file.name };
				setPhotos(current => [...current, photo]);
			} catch (err) {
				console.warn("Couldn't prepare a photo", err);
				if (version !== formVersion.current) return;
				unreadable.push(file.name);
			}
		}
		const problems = [];
		if (unreadable.length) {
			problems.push(`Couldn't read ${unreadable.join(", ")}, so it wasn't added. Use a JPEG, PNG or WebP photo.`);
		}
		if (files.length > room) problems.push(`A pet can have ${MAX_PHOTOS} photos; ${files.length - room} left out.`);
		setPhotoMessage(problems.join(" "));
		setImageProcessing(false);
	};

	const handleIconChange = (e: Event) => {
		const target = e.target as HTMLInputElement;
		const file = target.files?.[0];
		if (file) {
			setIconFile(file);
			const reader = new FileReader();
			reader.onload = e => setIconPreview(e.target?.result as string);
			reader.readAsDataURL(file);
		}
	};

	const handleIconRemove = () => {
		setIconFile(null);
		setIconPreview("");
	};

	const uploadImage = async (file: File | null, thumb?: File | null): Promise<string | null> => {
		if (!file) return null;
		try {
			const formData = new FormData();
			formData.append("image", file);
			if (thumb) formData.append("thumb", thumb);
			const response = await apiRequestWithFormData("/api/admin/pets/upload-image", formData);
			if (response.ok) {
				const data = await response.json();
				return data.imageUrl;
			}
			return null;
		} catch (err) {
			return null;
		}
	};

	// Uploads the new photos. Each one that makes it keeps its URL, so pressing save again only retries
	// the ones that failed. Returns the URLs in order, or null when the pet shouldn't be saved yet.
	const uploadPhotos = async (version: number): Promise<string[] | null> => {
		const done: PetPhoto[] = [];
		for (const photo of photos) {
			const url = photo.url ?? (await uploadImage(photo.file, photo.thumb));
			if (version !== formVersion.current) return null;
			done.push(url ? { ...photo, url, file: null, failed: false } : { ...photo, failed: true });
		}
		setPhotos(done);
		const failed = done.filter(photo => photo.failed);
		if (failed.length) {
			const names = failed.map(photo => photo.name).join(", ");
			setError(`Failed to upload ${names}`);
			const button = editingPet ? "Update" : "Create";
			const them = failed.length > 1 ? "them" : "it";
			setPhotoMessage(
				`Failed to upload ${names}. The pet isn't saved yet: press ${button} to retry ${them}, or remove ${them}.`
			);
			return null;
		}
		return done.map(photo => photo.url as string);
	};

	const handleSubmit = async () => {
		if (imageProcessing || saving) return;
		const version = formVersion.current;
		setSaving(true);
		try {
			await savePet(version);
		} finally {
			if (version === formVersion.current) setSaving(false);
		}
	};

	const savePet = async (version: number) => {
		setError("");
		setPhotoMessage("");
		const uploaded = await uploadPhotos(version);
		if (!uploaded) return;
		const [imageUrl = "", ...additionalPhotos] = uploaded;
		let { iconUrl } = formData;
		if (iconFile) {
			const uploadedIconUrl = await uploadImage(iconFile);
			if (version !== formVersion.current) return;
			if (uploadedIconUrl) iconUrl = uploadedIconUrl;
			else {
				setError("Failed to upload the icon");
				return;
			}
		}
		const submitData = {
			...formData,
			imageUrl,
			additionalPhotos,
			iconUrl,
			age: formData.age ? parseInt(formData.age) : undefined,
		};
		if (editingPet) {
			await updateItem<Pet, typeof submitData>(
				"/api/admin/pets",
				editingPet.id,
				submitData,
				() => {
					// Update local state directly instead of refetching
					setPets(prevPets =>
						prevPets.map(pet =>
							pet.id === editingPet.id ? { ...pet, ...submitData, updatedAt: new Date().toISOString() } : pet
						)
					);
					handleCancel();
				},
				undefined,
				setError
			);
		} else {
			await createItem<Pet, typeof submitData>(
				"/api/admin/pets",
				submitData,
				() => {
					// For create, we need to refetch since we don't have the new pet's ID
					fetchPets();
					handleCancel();
				},
				undefined,
				setError
			);
		}
	};

	const handleDelete = async (id: number) => {
		const confirmed = await confirmDelete("this pet");
		if (!confirmed) return;

		await deleteItem(
			"/api/admin/pets",
			id,
			() => {
				setPets(prevPets => prevPets.filter(pet => pet.id !== id));
			},
			undefined,
			setError
		);
	};

	return (
		<ManagerLayout title="Pet Management" loading={loading} error={error} onCreate={handleCreate} createButtonText="Add New Pet">
			{(isCreating || editingPet) && (
				<PetForm
					formData={formData}
					setFormData={setFormData}
					onSubmit={handleSubmit}
					onCancel={handleCancel}
					editingItem={editingPet}
					photoField={{
						photos,
						processing: imageProcessing,
						saving,
						message: photoMessage,
						onPick: handlePhotosPick,
						onChange: setPhotos,
					}}
					iconFile={iconFile}
					iconPreview={iconPreview}
					onIconChange={handleIconChange}
					onIconRemove={handleIconRemove}
				/>
			)}

			<div className="flex-grow-1 overflow-auto">
				{pets.map(pet => (
					<div key={pet.id} className={`card mb-2 ${!pet.isActive ? "opacity-75 bg-light" : ""}`}>
						<div className="card-body">
							<div className="d-flex gap-3">
								{pet.iconUrl && (
									<div className="flex-shrink-0 d-flex flex-column align-items-center me-2">
										<img
											src={pet.iconUrl}
											alt={pet.name + " icon"}
											className="img-thumbnail border border-primary"
											style={{ width: "48px", height: "48px", objectFit: "cover" }}
										/>
										<small className="text-muted">Icon</small>
									</div>
								)}
								{pet.imageUrl && (
									<div className="flex-shrink-0">
										<img
											src={pet.imageUrl}
											alt={pet.name}
											className="img-thumbnail"
											style={{ width: "80px", height: "80px", objectFit: "cover" }}
										/>
									</div>
								)}
								<div className="flex-grow-1">
									<div className="d-flex align-items-center gap-2 mb-1">
										<h5 className="card-title mb-0">{pet.name}</h5>
										{pet.nickname && <span className="text-muted fst-italic">({pet.nickname})</span>}
										<span className={`badge ${pet.isActive ? "bg-success" : "bg-secondary"}`}>
											{pet.isActive ? "Active" : "Inactive"}
										</span>
										{pet.isMemorial && (
											<span className="badge bg-info">
												Memorial
											</span>
										)}
									</div>
									<p className="text-muted small mb-1">
										{pet.species} • {pet.breed || "Unknown breed"} • {pet.age ? ` ${pet.age} years old` : ""}
									</p>
									{pet.color && <p className="small mb-1">Color: {pet.color}</p>}
									{pet.personality && <p className="small mb-0">Personality: {pet.personality}</p>}
								</div>
								<div className="d-flex gap-2">
									<button onClick={() => handleEdit(pet)} className="btn btn-warning btn-sm">
										Edit
									</button>
									<button onClick={() => handleDelete(pet.id)} className="btn btn-danger btn-sm">
										Delete
									</button>
								</div>
							</div>
						</div>
					</div>
				))}
			</div>
		</ManagerLayout>
	);
};
