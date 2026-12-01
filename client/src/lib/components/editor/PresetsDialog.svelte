<script>
	import Button from '$lib/components/ui/Button.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { FIELD_KINDS, newId } from '$lib/story/model';
	import { getEditor } from '$lib/story/store.svelte.js';
	import PresetFieldList from './PresetFieldList.svelte';

	/** @type {{ open: boolean }} */
	let { open = $bindable() } = $props();

	const editor = getEditor();
	/** @type {Record<import('$lib/story/model').FieldKind, { label: string, example: string }>} */
	const KINDS = {
		choice: { label: 'Choices', example: 'condition' },
		node: { label: 'Nodes', example: 'mood' }
	};
	const KIND_IDS = /** @type {import('$lib/story/model').FieldKind[]} */ (['choice', 'node']);
	const input =
		'rounded-md border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900 placeholder:text-stone-400 focus:border-accent-500 focus:ring-accent-500';

	/** @type {HTMLDialogElement | undefined} */
	let element = $state();

	/** Which presets are edited. @type {import('$lib/story/model').FieldKind} */
	let kind = $state('choice');
	/**
	 * Working copy: half-typed keys stay visible here, while only valid ones are saved.
	 * @type {import('$lib/story/model').Preset[]}
	 */
	let draft = $state([]);
	/** True once `draft` holds the current presets, so a stale copy is never saved. */
	let editing = $state(false);

	/** Switch to the presets of `next` (kind and draft change together). @param {import('$lib/story/model').FieldKind} next */
	function edit(next) {
		kind = next;
		draft = structuredClone($state.snapshot(editor.presets(next)));
	}

	$effect(() => {
		if (!element) return;
		if (open && !element.open) {
			edit(kind);
			editing = true;
			element.showModal();
		}
		if (!open && element.open) element.close();
		if (!open) editing = false;
	});

	// Every edit is saved right away with the story.
	$effect(() => {
		const presets = $state.snapshot(draft);
		if (editing) editor.setPresets(kind, presets);
	});

	function addPreset() {
		draft.push({
			id: newId(),
			name: `Preset ${draft.length + 1}`,
			default: draft.length === 0,
			fields: [{ key: KINDS[kind].example, type: 'text', value: '' }]
		});
	}

	/** @param {import('$lib/story/model').Preset} preset */
	function toggleDefault(preset) {
		const isDefault = !preset.default;
		for (const other of draft) other.default = false;
		preset.default = isDefault;
	}
</script>

<dialog
	bind:this={element}
	onclose={() => (open = false)}
	class="w-full max-w-xl rounded-xl bg-white p-0 shadow-xl backdrop:bg-stone-900/40 backdrop:backdrop-blur-sm"
>
	<div class="border-b border-stone-200 p-5">
		<div class="flex items-center justify-between gap-3">
			<h2 class="text-base font-semibold text-stone-900">Presets</h2>
			<div class="flex rounded-lg bg-stone-100 p-0.5" role="tablist" aria-label="Presets for">
				{#each KIND_IDS as id (id)}
					<button
						type="button"
						role="tab"
						aria-selected={kind === id}
						onclick={() => edit(id)}
						class="rounded-md px-3 py-1 text-sm font-medium {kind === id
							? 'bg-white text-stone-900 shadow-sm'
							: 'text-stone-500 hover:text-stone-900'}"
					>
						{KINDS[id].label}
					</button>
				{/each}
			</div>
		</div>
		<p class="mt-2 text-sm text-stone-600">
			{#if kind === 'choice'}
				A preset is a set of custom keys – e.g. <code class="font-mono text-xs">condition</code> to
				lock a choice behind a stat, or <code class="font-mono text-xs">effect</code> for what it
				does. Apply presets with the
				<Icon name="tag" class="inline size-4 align-text-bottom" /> button on a choice; the default preset
				is added to every new choice. Any choice can also get keys of its own.
			{:else}
				A preset is a set of custom keys for dialogue nodes – e.g. a
				<code class="font-mono text-xs">mood</code> dropdown for the speaker's expression. A
				dropdown option can bring keys of its own (e.g.
				<code class="font-mono text-xs">type: cutscene</code>
				→ fade settings), which a node only has while that option is selected. Apply presets with the
				<Icon name="tag" class="inline size-4 align-text-bottom" /> button in a node's header; the default
				preset is added to every new node. Any node can also get keys of its own.
			{/if}
		</p>
	</div>

	<div class="max-h-[60vh] space-y-3 overflow-y-auto p-5">
		{#each draft as preset, presetIndex (preset.id)}
			<section class="rounded-lg p-3 ring-1 ring-stone-200">
				<div class="flex items-center gap-2">
					<input
						bind:value={preset.name}
						aria-label="Preset name"
						placeholder="Preset name"
						class="{input} min-w-0 flex-1 font-medium"
					/>
					<button
						type="button"
						onclick={() => toggleDefault(preset)}
						aria-pressed={preset.default}
						title="New {kind === 'choice'
							? 'choices'
							: 'nodes'} start with the keys of the default preset"
						class="rounded-full px-2.5 py-1 text-xs font-medium ring-1 {preset.default
							? 'bg-accent-600 text-white ring-accent-600'
							: 'text-stone-500 ring-stone-300 hover:text-stone-900'}"
					>
						Default
					</button>
					<button
						type="button"
						onclick={() => draft.splice(presetIndex, 1)}
						aria-label="Delete preset {preset.name}"
						title="Delete preset ({kind === 'choice' ? 'choices' : 'nodes'} keep their keys)"
						class="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-600"
					>
						<Icon name="trash" class="size-4" />
					</button>
				</div>

				<div class="mt-3">
					<PresetFieldList fields={preset.fields} reserved={FIELD_KINDS[kind].reserved} />
				</div>
			</section>
		{:else}
			<p class="py-4 text-center text-sm text-stone-500">No presets yet.</p>
		{/each}
		<Button variant="secondary" size="sm" onclick={addPreset}>
			<Icon name="plus" class="size-4" /> New preset
		</Button>
	</div>

	<div class="flex justify-end rounded-b-xl bg-stone-50 px-5 py-3">
		<Button onclick={() => (open = false)}>Done</Button>
	</div>
</dialog>
