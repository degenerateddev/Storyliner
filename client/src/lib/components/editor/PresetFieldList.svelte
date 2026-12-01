<script>
	import Button from '$lib/components/ui/Button.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import {
		changeFieldType,
		cleanKey,
		cleanOptions,
		FIELD_TYPES,
		fieldValue,
		renameChildren
	} from '$lib/story/model';
	import PresetFieldList from './PresetFieldList.svelte';

	/**
	 * The keys of a preset, or the keys one dropdown option brings (`ancestors` non-empty).
	 * Edited in place: `fields` is part of the dialog's draft.
	 * @type {{
	 *   fields: import('$lib/story/model').Field[],
	 *   reserved: string[],
	 *   ancestors?: string[]
	 * }}
	 * `ancestors`: keys of the dropdowns above this list; a key cannot repeat one of them.
	 */
	let { fields, reserved, ancestors = [] } = $props();

	const TYPE_LABELS = { text: 'Text', number: 'Number', boolean: 'Yes/No', dropdown: 'Dropdown' };
	const input =
		'rounded-md border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900 placeholder:text-stone-400 focus:border-accent-500 focus:ring-accent-500';

	/** Open option lists, as "index:option". @type {string | null} */
	let openOption = $state(null);

	function addField() {
		let n = 1;
		const taken = (/** @type {string} */ key) =>
			fields.some((field) => field.key === key) || ancestors.includes(key);
		while (taken(`key${n}`)) n++;
		fields.push({ key: `key${n}`, type: 'text', value: '' });
	}

	/**
	 * Why a key will not be saved, if it will not.
	 * @param {number} index
	 */
	function keyProblem(index) {
		const raw = fields[index].key;
		const key = cleanKey(raw, reserved);
		if (!key)
			return reserved.includes(raw.trim()) ? `"${raw.trim()}" is used by Storyliner` : 'Empty';
		if (
			ancestors.includes(key) ||
			fields.slice(0, index).some((field) => cleanKey(field.key, reserved) === key)
		)
			return 'Duplicate key';
		return '';
	}

	/** @param {import('$lib/story/model').Field} field @param {string} text - comma separated */
	function setOptions(field, text) {
		const options = cleanOptions(text);
		const children = renameChildren($state.snapshot(field), options);
		field.options = options;
		field.value = fieldValue('dropdown', field.value, options);
		if (children) field.children = children;
		else delete field.children;
	}

	/**
	 * Show or hide the keys of an option (an empty list is created to add keys to).
	 * @param {import('$lib/story/model').Field} field
	 * @param {number} index
	 * @param {string} option
	 */
	function toggleOption(field, index, option) {
		const id = `${index}:${option}`;
		if (openOption === id) {
			openOption = null;
			return;
		}
		field.children ??= {};
		field.children[option] ??= [];
		openOption = id;
	}

	/** @param {import('$lib/story/model').Field} field @param {string} option */
	const childCount = (field, option) => field.children?.[option]?.length ?? 0;
</script>

{#if fields.length}
	<div
		class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5"
	>
		<span class="text-xs font-medium text-stone-500">Key</span>
		<span class="text-xs font-medium text-stone-500">Type</span>
		<span class="text-xs font-medium text-stone-500">Default value</span>
		<span></span>
		{#each fields as field, index (index)}
			{@const problem = keyProblem(index)}
			<input
				bind:value={field.key}
				aria-label="Key"
				aria-invalid={!!problem}
				title={problem || 'Key'}
				spellcheck="false"
				class="{input} font-mono {problem ? '!border-red-400' : ''}"
			/>
			<select
				value={field.type}
				onchange={(event) =>
					(fields[index] = changeFieldType(
						$state.snapshot(field),
						/** @type {import('$lib/story/model').FieldType} */ (event.currentTarget.value)
					))}
				aria-label="Type"
				class="{input} pr-8"
			>
				{#each FIELD_TYPES as type (type)}
					<option value={type}>{TYPE_LABELS[type]}</option>
				{/each}
			</select>
			{#if field.type === 'boolean'}
				<label class="flex items-center gap-2 px-1 text-sm text-stone-600">
					<input
						type="checkbox"
						checked={field.value === true}
						onchange={(event) => (field.value = event.currentTarget.checked)}
						class="rounded border-stone-300 text-accent-600 focus:ring-accent-500"
					/>
					{field.value ? 'true' : 'false'}
				</label>
			{:else if field.type === 'dropdown'}
				<select bind:value={field.value} aria-label="Default value" class="{input} pr-8">
					<option value="">(none)</option>
					{#each field.options ?? [] as option (option)}
						<option value={option}>{option}</option>
					{/each}
				</select>
			{:else if field.type === 'number'}
				<input type="number" bind:value={field.value} aria-label="Default value" class={input} />
			{:else}
				<div class="flex min-w-0 items-center gap-1">
					<input
						bind:value={field.value}
						aria-label="Default value"
						placeholder="(empty)"
						class="{input} min-w-0 flex-1"
					/>
					<button
						type="button"
						onclick={() => {
							if (field.translatable) delete field.translatable;
							else field.translatable = true;
						}}
						title={field.translatable
							? 'Translatable: every language keeps its own value when syncing. Click to make it a plain key.'
							: 'Make translatable (player-facing text): every language keeps its own value when syncing'}
						aria-label="Translatable"
						aria-pressed={!!field.translatable}
						class="shrink-0 rounded p-1 hover:bg-stone-100 hover:text-accent-600 {field.translatable
							? 'text-accent-600'
							: 'text-stone-300'}"
					>
						<Icon name="language" class="size-4" />
					</button>
				</div>
			{/if}
			<button
				type="button"
				onclick={() => fields.splice(index, 1)}
				aria-label="Remove key"
				class="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-600"
			>
				<Icon name="x" class="size-4" />
			</button>
			{#if field.type === 'dropdown'}
				<input
					value={(field.options ?? []).join(', ')}
					onchange={(event) => setOptions(field, event.currentTarget.value)}
					aria-label="Options of {field.key}"
					placeholder="Options, comma separated – e.g. happy, sad, angry"
					spellcheck="false"
					class="{input} col-span-3 text-xs"
				/>
				<span></span>
				{#if field.options?.length}
					<div class="col-span-4 mb-1 flex flex-wrap items-center gap-1">
						<span
							class="text-xs text-stone-500"
							title="Keys that are only added to a node or choice while this option is selected"
							>Keys per option:</span
						>
						{#each field.options as option (option)}
							{@const id = `${index}:${option}`}
							{@const count = childCount(field, option)}
							<button
								type="button"
								onclick={() => toggleOption(field, index, option)}
								aria-expanded={openOption === id}
								title="Keys added while {field.key} is {option}"
								class="rounded-full px-2 py-0.5 text-xs ring-1 {openOption === id
									? 'bg-accent-600 text-white ring-accent-600'
									: count
										? 'text-stone-800 ring-stone-300 hover:ring-accent-500'
										: 'text-stone-400 ring-stone-200 hover:text-stone-800'}"
							>
								{option}{count ? ` (${count})` : ''}
							</button>
						{/each}
					</div>
					{#each field.options as option (option)}
						{#if openOption === `${index}:${option}` && field.children?.[option]}
							<div class="col-span-4 mb-2 border-l-2 border-accent-200 pl-3">
								<p class="mb-1 text-xs text-stone-500">
									Keys while <code class="font-mono">{field.key}</code> is
									<code class="font-mono">{option}</code>
								</p>
								<PresetFieldList
									fields={field.children[option]}
									{reserved}
									ancestors={[...ancestors, cleanKey(field.key, reserved)]}
								/>
							</div>
						{/if}
					{/each}
				{/if}
			{/if}
		{/each}
	</div>
{/if}
<Button variant="ghost" size="sm" class="mt-2" onclick={addField}>
	<Icon name="plus" class="size-4" /> Key
</Button>
