export interface Pet {
	id: number;
	name: string;
	species: string;
	breed?: string;
	age?: number;
	color?: string;
	personality?: string;
	specialAbilities?: string;
	favoriteFood?: string;
	favoriteToy?: string;
	originStory?: string;
	description?: string;
	dexId?: string;
	imageUrl?: string;
	/** Photos shown after imageUrl, in order. */
	additionalPhotos?: string[] | null;
	iconUrl?: string;
	stats?: string;
	nickname?: string;
	adoptedDate?: string;
	isActive: boolean;
	isMemorial?: boolean;
	createdAt: string;
	updatedAt: string;
}

export interface PetManagerProps {
	lastFocusTime?: number;
}

export interface PetFormState {
	name: string;
	species: string;
	breed: string;
	age: string;
	color: string;
	personality: string;
	specialAbilities: string;
	favoriteFood: string;
	favoriteToy: string;
	originStory: string;
	description: string;
	dexId: string;
	imageUrl: string;
	iconUrl: string;
	stats: string;
	nickname: string;
	adoptedDate: string;
	isActive: boolean;
	isMemorial: boolean;
}

/** One photo in the admin form, saved or waiting to upload. The first is the main one. */
export interface PetPhoto {
	key: string;
	/** What the thumbnail shows: the saved URL, or a local preview of a new file. */
	src: string;
	/** Where it's stored, once uploaded. */
	url: string | null;
	/** A new photo still to be uploaded. */
	file: File | null;
	/** The new photo's thumbnail, uploaded with it. */
	thumb?: File | null;
	/** The picked file's name, for messages. */
	name: string;
	failed?: boolean;
}

export interface PetPhotosFieldProps {
	photos: PetPhoto[];
	/** True while newly picked photos are being prepared. */
	processing: boolean;
	saving: boolean;
	message: string;
	onPick: (files: File[]) => void;
	onChange: (photos: PetPhoto[]) => void;
}

export type PetFormProps = {
	formData: PetFormState;
	setFormData: (data: PetFormState) => void;
	onSubmit: () => void;
	onCancel: () => void;
	editingItem: Pet | null;
	/** Submitting waits while photos are being prepared or saved. */
	photoField: PetPhotosFieldProps;
	iconFile: File | null;
	iconPreview: string;
	onIconChange: (e: Event) => void;
	onIconRemove: () => void;
}; 