<script>
	import { onDestroy } from 'svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { mediaKind } from '$lib/story/model';
	import { getEditor } from '$lib/story/store.svelte.js';

	/**
	 * Images and sounds attached to a line (e.g. the sounds of a cutscene), in order.
	 * Files are uploaded to the project; exports put them next to the dialogue.
	 * @type {{
	 *   media: import('$lib/story/model').MediaRef[],
	 *   onchange: (media: import('$lib/story/model').MediaRef[]) => void
	 * }}
	 */
	let { media, onchange } = $props();

	const editor = getEditor();
	const ACCEPT = 'image/*,audio/*';

	/** Files being uploaded. @type {{ key: number, name: string }[]} */
	let uploading = $state([]);
	let uploads = 0;
	let error = $state('');
	/** @type {HTMLInputElement | undefined} */
	let input;

	/** Upload files and attach them after the current ones. @param {Iterable<File>} files */
	export async function upload(files) {
		error = '';
		const list = [...files];
		const accepted = list.filter((file) => /^(audio|image)\//.test(file.type) || !file.type);
		if (accepted.length < list.length) error = 'Only images and sounds can be attached.';
		const pending = accepted.map((file) => ({ key: uploads++, name: file.name }));
		uploading = [...uploading, ...pending];
		const results = await Promise.allSettled(accepted.map((file) => editor.uploadMedia(file)));
		uploading = uploading.filter((entry) => !pending.some((done) => done.key === entry.key));

		/** @type {import('$lib/story/model').MediaRef[]} */
		const added = [];
		for (const [index, result] of results.entries()) {
			if (result.status === 'fulfilled') added.push(result.value);
			else error = `${accepted[index].name}: ${result.reason?.message ?? 'upload failed'}`;
		}
		// `media` is read now, so files removed or moved while uploading stay that way.
		if (added.length) onchange([...media, ...added]);
	}

	/** @param {string} id */
	const remove = (id) => onchange(media.filter((file) => file.id !== id));

	/** @param {number} index */
	function moveUp(index) {
		const next = [...media];
		[next[index - 1], next[index]] = [next[index], next[index - 1]];
		onchange(next);
	}

	/** One sound plays at a time. */
	let playing = $state(/** @type {string | null} */ (null));
	/** @type {HTMLAudioElement | null} */
	let audio = null;

	/** @param {string} id */
	function togglePlay(id) {
		audio?.pause();
		if (playing === id) {
			playing = null;
			return;
		}
		audio = new Audio(editor.mediaUrl(id));
		audio.onended = () => (playing = null);
		audio.onerror = () => {
			playing = null;
			error = 'The sound could not be played.';
		};
		playing = id;
		audio.play().catch(() => (playing = null));
	}
	onDestroy(() => audio?.pause());

	let dragging = $state(false);
	/** @param {DragEvent} event */
	const hasFiles = (event) => event.dataTransfer?.types.includes('Files') ?? false;
</script>

<div
	role="list"
	aria-label="Attached images and sounds"
	ondragover={(event) => {
		if (!hasFiles(event)) return;
		event.preventDefault();
		event.stopPropagation();
		dragging = true;
	}}
	ondragleave={() => (dragging = false)}
	ondrop={(event) => {
		if (!hasFiles(event)) return;
		event.preventDefault();
		event.stopPropagation();
		dragging = false;
		upload(event.dataTransfer?.files ?? []);
	}}
	class="mx-3 mb-1 space-y-1 rounded-md bg-stone-50 p-1.5 ring-1 {dragging
		? 'ring-2 ring-accent-500'
		: 'ring-stone-200'}"
>
	{#each media as file, index (file.id)}
		{@const kind = mediaKind(file.type)}
		<div role="listitem" class="flex items-center gap-1.5">
			{#if kind === 'image'}
				<button
					type="button"
					onclick={() => window.open(editor.mediaUrl(file.id), '_blank', 'noopener')}
					title="Open {file.name}"
					aria-label="Open {file.name}"
					class="nodrag block size-6 shrink-0 overflow-hidden rounded bg-white ring-1 ring-stone-200 hover:ring-accent-500"
				>
					<img src={editor.mediaUrl(file.id)} alt="" class="size-full object-cover" />
				</button>
			{:else}
				<button
					type="button"
					onclick={() => togglePlay(file.id)}
					title={playing === file.id ? 'Stop' : `Play ${file.name}`}
					aria-label={playing === file.id ? `Stop ${file.name}` : `Play ${file.name}`}
					class="nodrag flex size-6 shrink-0 items-center justify-center rounded bg-white text-stone-500 ring-1 ring-stone-200 hover:text-accent-600"
				>
					<Icon name={playing === file.id ? 'stop' : 'play'} class="size-3" />
				</button>
			{/if}
			<span class="min-w-0 flex-1 truncate text-xs text-stone-700" title={file.name}>
				{file.name}
			</span>
			{#if index > 0}
				<button
					type="button"
					onclick={() => moveUp(index)}
					title="Move up (sounds play in this order)"
					aria-label="Move {file.name} up"
					class="nodrag rounded p-0.5 text-stone-400 hover:bg-white hover:text-accent-600"
				>
					<Icon name="arrowUp" class="size-3" />
				</button>
			{/if}
			<button
				type="button"
				onclick={() => remove(file.id)}
				title="Remove from this line"
				aria-label="Remove {file.name}"
				class="nodrag rounded p-0.5 text-stone-400 hover:bg-white hover:text-red-600"
			>
				<Icon name="x" class="size-3" />
			</button>
		</div>
	{/each}
	{#each uploading as { key, name } (key)}
		<div class="flex items-center gap-1.5 text-xs text-stone-400">
			<span class="size-6 shrink-0 animate-pulse rounded bg-stone-200"></span>
			<span class="min-w-0 flex-1 truncate">Uploading {name}…</span>
		</div>
	{/each}
	{#if error}
		<p role="alert" class="px-1 text-[11px] text-red-600">{error}</p>
	{/if}
	<button
		type="button"
		onclick={() => input?.click()}
		title="Attach images or sounds (or drop files here)"
		class="nodrag flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-medium text-stone-500 hover:bg-white hover:text-accent-600"
	>
		<Icon name="plus" class="size-3" /> Image / sound
	</button>
	<input
		bind:this={input}
		type="file"
		accept={ACCEPT}
		multiple
		hidden
		onchange={(event) => {
			upload(event.currentTarget.files ?? []);
			event.currentTarget.value = '';
		}}
	/>
</div>
