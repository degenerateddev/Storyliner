import { mediaKind } from '$lib/story/model';

/** Folder of the attached files in an export, next to the exported dialogue files. */
export const MEDIA_FOLDER = 'media';

/**
 * Every file attached to the lines of some sections, each once, in canvas order.
 * @param {any[][]} sectionLists - e.g. the sections of each exported language
 * @returns {import('$lib/story/model').MediaRef[]}
 */
export function collectMedia(sectionLists) {
	/** @type {Map<string, import('$lib/story/model').MediaRef>} */
	const media = new Map();
	for (const sections of sectionLists)
		for (const section of sections)
			for (const text of section.texts)
				for (const file of text.data.media ?? []) if (!media.has(file.id)) media.set(file.id, file);
	return [...media.values()];
}

/** @param {string} name */
function safeName(name) {
	const cleaned = name
		.normalize('NFC')
		.replace(/\p{Cc}+/gu, '')
		.replace(/[\\/:*?"<>|]+/g, '_')
		.replace(/^\.+/, '')
		.trim();
	return cleaned || 'file';
}

/**
 * Path of each attached file in the export: `media/<file name>`, numbered when two different
 * files share a name (names are compared case-insensitively, like on Windows and macOS).
 * @param {import('$lib/story/model').MediaRef[]} media
 * @returns {Map<string, string>} file id -> path
 */
export function mediaPaths(media) {
	/** @type {Map<string, string>} */
	const paths = new Map();
	const taken = new Set();
	for (const file of media) {
		if (paths.has(file.id)) continue;
		const name = safeName(file.name);
		const dot = name.lastIndexOf('.');
		const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
		let candidate = name;
		for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${extension}`;
		taken.add(candidate.toLowerCase());
		paths.set(file.id, `${MEDIA_FOLDER}/${candidate}`);
	}
	return paths;
}

/**
 * How a line's attachments appear in an export: the path inside the export, the original file
 * name and the kind (`audio`, `image` or `file`), in the order they were attached.
 * @param {import('$lib/story/model').MediaRef[]} media
 * @param {Map<string, string>} paths - from `mediaPaths`
 */
export const exportedMedia = (media, paths) =>
	media.map((file) => ({
		path: paths.get(file.id) ?? `${MEDIA_FOLDER}/${safeName(file.name)}`,
		name: file.name,
		type: mediaKind(file.type)
	}));
