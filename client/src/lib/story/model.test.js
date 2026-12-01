import { describe, expect, it } from 'vitest';
import { flowToStory, storyToFlow } from './convert';
import {
	applyPreset,
	changeFieldType,
	cleanKey,
	cleanOptions,
	descendantKeys,
	fieldDepths,
	fromFields,
	LINE_KEYS,
	normalizePresets,
	removeField,
	renameChildren,
	setDropdownValue,
	toFields,
	normalizeStory,
	splitFields,
	CHOICE_KEYS
} from './model';

/** @param {string} id @param {string[]} next @param {any[]} [choices] @param {object} [extra] */
const text = (id, next, choices, extra = {}) => ({
	meta: { id, type: 'text', parentId: 'S1', position: '0,0' },
	data: { character: null, content: id, next, choices, ...extra }
});

const story = (/** @type {any[]} */ texts, extra = {}) =>
	normalizeStory({
		name: 'Keys',
		...extra,
		sections: [{ meta: { id: 'S1', position: '0,0', size: '640,400' }, label: 'S', texts }]
	});

/** The single graph of a test story. @param {any} normalized */
const graphOf = (normalized) => normalized.graphs[0];

describe('choice custom keys', () => {
	it('splits editable keys from Storyliner keys and nested data', () => {
		expect(
			splitFields(
				{ id: 'C1', text: 'Hi', next: '', cost: 5, locked: true, stat: 'str', ext: { a: 1 } },
				CHOICE_KEYS
			)
		).toEqual({
			values: { cost: 5, locked: true, stat: 'str' },
			rest: { id: 'C1', text: 'Hi', next: '', ext: { a: 1 } }
		});
	});

	it('rejects keys Storyliner owns', () => {
		expect(cleanKey(' needs stat ')).toBe('needs_stat');
		expect(cleanKey('next')).toBe('');
		expect(cleanKey('meta')).toBe('');
		expect(cleanKey('content', LINE_KEYS)).toBe('');
		expect(cleanKey('text', LINE_KEYS)).toBe('text');
	});

	it('round-trips custom keys through the canvas', () => {
		const original = story([
			text(
				'A',
				[],
				[{ id: 'C1', text: 'Go', next: 'B', condition: 'str >= 5', cost: 2, ext: { a: 1 } }]
			),
			text('B', [])
		]);
		const { nodes, edges } = storyToFlow(graphOf(original));
		const choice = nodes.find((node) => node.id === 'A').data.choices[0];
		expect(choice.fields).toEqual([
			{ key: 'condition', type: 'text', value: 'str >= 5' },
			{ key: 'cost', type: 'number', value: 2 }
		]);

		choice.fields = [{ key: 'condition', type: 'text', value: 'str >= 6' }];
		const saved = flowToStory(nodes, edges, []);
		expect(saved.sections[0].texts[0].data.choices[0]).toEqual({
			ext: { a: 1 },
			condition: 'str >= 6',
			id: 'C1',
			text: 'Go',
			next: 'B'
		});
	});

	it('keeps dropdown options in meta.options', () => {
		const original = story([
			text(
				'A',
				[],
				[
					{
						id: 'C1',
						text: 'Go',
						next: '',
						tone: 'calm',
						meta: { options: { tone: ['calm', 'rude'] } }
					}
				]
			)
		]);
		const { nodes, edges } = storyToFlow(graphOf(original));
		const choice = nodes[1].data.choices[0];
		expect(choice.fields).toEqual([
			{ key: 'tone', type: 'dropdown', value: 'calm', options: ['calm', 'rude'] }
		]);

		choice.fields = [changeFieldType(choice.fields[0], 'text')];
		expect(flowToStory(nodes, edges, []).sections[0].texts[0].data.choices[0]).toEqual({
			id: 'C1',
			text: 'Go',
			next: '',
			tone: 'calm'
		});
	});

	it('turns plain arrows of a line with choices into choices', () => {
		const { nodes, edges } = storyToFlow(
			graphOf(
				story([
					text('A', ['C'], [{ id: 'C1', text: 'Go', next: 'B' }]),
					text('B', []),
					text('C', [])
				])
			)
		);
		expect(
			nodes.find((node) => node.id === 'A').data.choices.map((/** @type {any} */ c) => c.id)
		).toEqual(['C1', 'C2']);
		expect(
			edges.filter((edge) => edge.source === 'A').map((e) => [e.sourceHandle, e.target])
		).toEqual([
			['C1', 'B'],
			['C2', 'C']
		]);
	});

	it('does not generate ids used in other graphs', () => {
		const { nodes } = storyToFlow(
			graphOf(story([text('A', ['B'], [{ id: 'C1', text: 'Go', next: '' }]), text('B', [])])),
			['C2']
		);
		expect(nodes[1].data.choices.map((/** @type {any} */ c) => c.id)).toEqual(['C1', 'C3']);
	});
});

describe('node custom keys', () => {
	it('round-trips through the canvas, with dropdown options in meta.options', () => {
		const original = story([text('A', [], [], { mood: 'happy', volume: 3, ext: { a: 1 } })]);
		original.graphs[0].sections[0].texts[0].meta.options = { mood: ['happy', 'sad'] };
		const { nodes, edges } = storyToFlow(graphOf(original));
		expect(nodes[1].data.fields).toEqual([
			{ key: 'mood', type: 'dropdown', value: 'happy', options: ['happy', 'sad'] },
			{ key: 'volume', type: 'number', value: 3 }
		]);

		nodes[1].data.fields = [{ key: 'mood', type: 'dropdown', value: 'sad', options: ['sad'] }];
		const saved = flowToStory(nodes, edges, []).sections[0].texts[0];
		expect(saved.meta.options).toEqual({ mood: ['sad'] });
		expect(saved.data).toEqual({
			character: null,
			content: 'A',
			next: [],
			choices: [],
			ext: { a: 1 },
			mood: 'sad'
		});

		nodes[1].data.fields = [];
		const cleared = flowToStory(nodes, edges, []).sections[0].texts[0];
		expect(cleared.meta).not.toHaveProperty('options');
		expect(cleared.data).not.toHaveProperty('mood');
	});
});

describe('translatable keys', () => {
	it('round-trips the flag through the canvas in meta.translatable', () => {
		const original = story([
			text(
				'A',
				[],
				[{ id: 'C1', text: 'Hi', next: '', hint: 'Tip', meta: { translatable: ['hint'] } }],
				{
					objective: 'Brew',
					taskId: 'potion'
				}
			)
		]);
		original.graphs[0].sections[0].texts[0].meta.translatable = ['objective'];
		const { nodes, edges } = storyToFlow(graphOf(original));
		expect(nodes[1].data.fields).toEqual([
			{ key: 'objective', type: 'text', value: 'Brew', translatable: true },
			{ key: 'taskId', type: 'text', value: 'potion' }
		]);
		expect(nodes[1].data.choices[0].fields).toEqual([
			{ key: 'hint', type: 'text', value: 'Tip', translatable: true }
		]);

		const saved = flowToStory(nodes, edges, []).sections[0].texts[0];
		expect(saved.meta.translatable).toEqual(['objective']);
		expect(saved.data.choices[0].meta).toEqual({ translatable: ['hint'] });

		nodes[1].data.fields = [{ key: 'objective', type: 'text', value: 'Brew' }];
		nodes[1].data.choices[0].fields = [{ key: 'hint', type: 'text', value: 'Tip' }];
		const cleared = flowToStory(nodes, edges, []).sections[0].texts[0];
		expect(cleared.meta).not.toHaveProperty('translatable');
		expect(cleared.data.choices[0]).not.toHaveProperty('meta');
	});

	it('only keeps the flag on text keys', () => {
		const field = { key: 'k', type: /** @type {const} */ ('text'), value: 'a', translatable: true };
		expect(changeFieldType(field, 'text')).toEqual(field);
		expect(changeFieldType(field, 'dropdown')).not.toHaveProperty('translatable');
		const [preset] = normalizePresets([
			{
				name: 'P',
				fields: [
					{ key: 'objective', type: 'text', value: '', translatable: true },
					{ key: 'count', type: 'number', value: 1, translatable: true }
				]
			}
		]);
		expect(preset.fields).toEqual([
			{ key: 'objective', type: 'text', value: '', translatable: true },
			{ key: 'count', type: 'number', value: 1 }
		]);
		expect(applyPreset([], preset)[0]).toMatchObject({ key: 'objective', translatable: true });
	});
});

describe('field types', () => {
	it('cleans dropdown options', () => {
		expect(cleanOptions(' a, b ,, a ')).toEqual(['a', 'b']);
		expect(cleanOptions(['x', 2, null])).toEqual(['x', '2']);
	});

	it('turns a value into a dropdown with that value as option', () => {
		expect(changeFieldType({ key: 'k', type: 'text', value: 'calm' }, 'dropdown')).toEqual({
			key: 'k',
			type: 'dropdown',
			value: 'calm',
			options: ['calm']
		});
		expect(
			changeFieldType({ key: 'k', type: 'dropdown', value: 'a', options: ['a'] }, 'number')
		).toEqual({ key: 'k', type: 'number', value: 0 });
	});
});

describe('presets', () => {
	it('normalizes presets: one default, typed values, unique valid keys', () => {
		const presets = normalizePresets([
			{
				id: 'p1',
				name: 'Stat check',
				default: true,
				fields: [
					{ key: 'stat', type: 'text', value: 'str' },
					{ key: 'min', type: 'number', value: '5' },
					{ key: 'min', type: 'text' },
					{ key: 'id', type: 'text' },
					{ key: 'hidden', type: 'boolean', value: 'true' },
					{ key: 'tone', type: 'dropdown', value: 'loud', options: 'calm, rude' }
				]
			},
			{ id: 'p2', name: 'Effect', default: true, fields: [{ key: 'effect' }] }
		]);
		expect(presets.map((p) => p.default)).toEqual([true, false]);
		expect(presets[0].fields).toEqual([
			{ key: 'stat', type: 'text', value: 'str' },
			{ key: 'min', type: 'number', value: 5 },
			{ key: 'hidden', type: 'boolean', value: true },
			{ key: 'tone', type: 'dropdown', value: '', options: ['calm', 'rude'] }
		]);
		expect(presets[1].fields).toEqual([{ key: 'effect', type: 'text', value: '' }]);
	});

	it('replace the previous keys when applied, keeping values of shared keys', () => {
		const [preset] = normalizePresets([
			{
				fields: [
					{ key: 'stat', value: 'str' },
					{ key: 'min', type: 'number', value: 5 },
					{ key: 'max', type: 'number', value: 9 }
				]
			}
		]);
		expect(
			applyPreset(
				[
					{ key: 'old', type: 'text', value: 'gone' },
					{ key: 'stat', type: 'text', value: 'dex' },
					{ key: 'max', type: 'text', value: 'high' }
				],
				preset
			)
		).toEqual([
			{ key: 'stat', type: 'text', value: 'dex' },
			{ key: 'min', type: 'number', value: 5 },
			{ key: 'max', type: 'number', value: 9 }
		]);
	});

	it('are kept with the story, with the reserved keys of their kind', () => {
		const normalized = story([], {
			choicePresets: [{ id: 'p', name: 'P', fields: [] }],
			nodePresets: [{ id: 'n', name: 'N', fields: [{ key: 'content' }, { key: 'text' }] }]
		});
		expect(normalized.choicePresets).toEqual([{ id: 'p', name: 'P', default: false, fields: [] }]);
		expect(normalized.nodePresets[0].fields).toEqual([{ key: 'text', type: 'text', value: '' }]);
		expect(story([])).not.toHaveProperty('choicePresets');
		expect(story([])).not.toHaveProperty('nodePresets');
	});
});

describe('dialogue graphs', () => {
	it('reads a story with top-level sections as one graph', () => {
		const normalized = story([text('A', [])]);
		expect(normalized).not.toHaveProperty('sections');
		expect(normalized.graphs).toHaveLength(1);
		expect(normalized.graphs[0]).toMatchObject({ id: 'D1', name: 'Dialogue 1' });
		expect(normalized.graphs[0].sections[0].texts[0].meta.id).toBe('A');
	});

	it('always has a graph, with unique ids and names', () => {
		expect(normalizeStory({}).graphs).toEqual([{ id: 'D1', name: 'Dialogue 1', sections: [] }]);
		const { graphs } = normalizeStory({
			graphs: [{ id: 'x', name: 'Intro', sections: [] }, { id: 'x' }, null]
		});
		expect(graphs.map((/** @type {any} */ g) => [g.id, g.name])).toEqual([
			['x', 'Intro'],
			['D1', 'Dialogue 2']
		]);
	});

	it('keeps arrows inside their graph', () => {
		const section = (/** @type {string} */ id, /** @type {any[]} */ texts) => ({
			meta: { id, position: '0,0' },
			texts
		});
		const { graphs } = normalizeStory({
			graphs: [
				{ id: 'a', sections: [section('S1', [text('A', ['B'])])] },
				{ id: 'b', sections: [section('S2', [text('B', [])])] }
			]
		});
		expect(graphs[0].sections[0].texts[0].data.next).toEqual([]);
	});
});

describe('attached media', () => {
	const door = { id: 'm1', name: 'door.wav', type: 'audio/wav' };
	const portrait = { id: 'm2', name: 'portrait.png', type: 'image/png' };

	it('keeps valid references once each, and leaves lines without media alone', () => {
		const normalized = story([
			text('A', [], [], { media: [door, { name: 'no id' }, door, { id: 7 }] }),
			text('B', [], [], { media: [] })
		]);
		const [a, b] = normalized.graphs[0].sections[0].texts;
		expect(a.data.media).toEqual([door, { id: '7', name: '7', type: '' }]);
		expect(b.data).not.toHaveProperty('media');
	});

	it('round-trips through the canvas in order, and is never a custom key', () => {
		const original = story([text('A', [], [], { media: [door, portrait], mood: 'calm' })]);
		const { nodes, edges } = storyToFlow(graphOf(original));
		expect(nodes[1].data.media).toEqual([door, portrait]);
		expect(nodes[1].data.fields.map((/** @type {any} */ f) => f.key)).toEqual(['mood']);
		expect(nodes[1].data.raw.data).not.toHaveProperty('media');

		nodes[1].data.media = [portrait, door];
		expect(flowToStory(nodes, edges, []).sections[0].texts[0].data.media).toEqual([portrait, door]);
		nodes[1].data.media = [];
		expect(flowToStory(nodes, edges, []).sections[0].texts[0].data).not.toHaveProperty('media');
	});
});

describe('option keys (children of dropdown options)', () => {
	const [preset] = normalizePresets(
		[
			{
				fields: [
					{ key: 'mood', type: 'dropdown', value: 'None', options: ['None', 'Happy'] },
					{
						key: 'type',
						type: 'dropdown',
						value: 'text',
						options: ['text', 'worldTrigger', 'cutscene', 'gone'],
						children: {
							worldTrigger: [
								{
									key: 'minigame',
									type: 'dropdown',
									value: 'Potion',
									options: ['Potion', 'Sort'],
									children: {
										Potion: [
											{
												key: 'potionType',
												type: 'dropdown',
												value: 'Random',
												options: ['Random', 'Heiltrank']
											}
										],
										Unknown: [{ key: 'dropped' }]
									}
								},
								{ key: 'objective', type: 'text', value: '', translatable: true },
								{ key: 'objective', type: 'number' },
								{ key: 'content' }
							],
							cutscene: [{ key: 'fadeDuration', type: 'number', value: '0.5' }],
							gone: []
						}
					}
				]
			}
		],
		LINE_KEYS
	);

	it('are normalized recursively; children of unknown options and empty lists are dropped', () => {
		const type = preset.fields[1];
		expect(Object.keys(type.children ?? {})).toEqual(['worldTrigger', 'cutscene']);
		expect(type.children?.worldTrigger.map((f) => f.key)).toEqual(['minigame', 'objective']);
		expect(Object.keys(type.children?.worldTrigger[0].children ?? {})).toEqual(['Potion']);
		expect(type.children?.cutscene).toEqual([{ key: 'fadeDuration', type: 'number', value: 0.5 }]);
		// Changing the type away from dropdown drops them.
		expect(changeFieldType(type, 'text')).toEqual({ key: 'type', type: 'text', value: 'text' });
	});

	it('only the selected option brings its keys, recursively', () => {
		const fields = applyPreset([], preset);
		expect(fields.map((f) => f.key)).toEqual(['mood', 'type']);

		const trigger = setDropdownValue(fields, 'type', 'worldTrigger');
		expect(trigger.map((f) => f.key)).toEqual([
			'mood',
			'type',
			'minigame',
			'potionType',
			'objective'
		]);
		expect(trigger.find((f) => f.key === 'objective')?.translatable).toBe(true);
		expect(Object.fromEntries(fieldDepths(trigger))).toEqual({
			mood: 0,
			type: 0,
			minigame: 1,
			potionType: 2,
			objective: 1
		});
		expect([...descendantKeys(trigger, 'type')].sort()).toEqual([
			'minigame',
			'objective',
			'potionType'
		]);

		const sort = setDropdownValue(trigger, 'minigame', 'Sort');
		expect(sort.map((f) => f.key)).toEqual(['mood', 'type', 'minigame', 'objective']);

		const cutscene = setDropdownValue(sort, 'type', 'cutscene');
		expect(cutscene.map((f) => f.key)).toEqual(['mood', 'type', 'fadeDuration']);
		expect(removeField(trigger, 'minigame').map((f) => f.key)).toEqual([
			'mood',
			'type',
			'objective'
		]);
	});

	it('re-applying a preset keeps the values of the selected option keys', () => {
		const fields = setDropdownValue(applyPreset([], preset), 'type', 'worldTrigger').map((f) =>
			f.key === 'potionType' ? { ...f, value: 'Heiltrank' } : f
		);
		const again = applyPreset(fields, preset);
		expect(again.map((f) => f.key)).toEqual([
			'mood',
			'type',
			'minigame',
			'potionType',
			'objective'
		]);
		expect(again.find((f) => f.key === 'potionType')?.value).toBe('Heiltrank');
	});

	it('are stored in meta.children and survive the canvas round trip', () => {
		const fields = setDropdownValue(applyPreset([], preset), 'type', 'worldTrigger');
		const { values, options, translatable, children } = fromFields(fields);
		expect(values).toEqual({
			mood: 'None',
			type: 'worldTrigger',
			minigame: 'Potion',
			potionType: 'Random',
			objective: ''
		});
		// Only the top dropdown stores the tree; minigame finds its option keys inside it.
		expect(Object.keys(children ?? {})).toEqual(['type']);
		expect(toFields(values, options, translatable, children)).toEqual(fields);

		const original = story([text('L1', [], [], values)]);
		original.graphs[0].sections[0].texts[0].meta = {
			...original.graphs[0].sections[0].texts[0].meta,
			options,
			translatable,
			children
		};
		const { nodes, edges } = storyToFlow(graphOf(original));
		expect(nodes[1].data.fields).toEqual(fields);
		const saved = flowToStory(nodes, edges, []).sections[0].texts[0];
		expect(saved.meta.children).toEqual(children);
		expect(saved.meta.translatable).toEqual(['objective']);
		expect(
			setDropdownValue(nodes[1].data.fields, 'type', 'text').map((/** @type {any} */ f) => f.key)
		).toEqual(['mood', 'type']);
	});

	it('follow renamed options when the number of options stays the same', () => {
		const type = preset.fields[1];
		const renamed = renameChildren(type, ['text', 'worldTrigger', 'scene', 'gone']);
		expect(Object.keys(renamed ?? {})).toEqual(['worldTrigger', 'scene']);
		const removed = renameChildren(type, ['text', 'worldTrigger']);
		expect(Object.keys(removed ?? {})).toEqual(['worldTrigger']);
	});
});

describe('switching options', () => {
	/** @param {number} n */
	const items = (n) =>
		Array.from({ length: n }, (_, i) => [
			{
				key: `item${i + 1}Type`,
				type: 'dropdown',
				value: 'Letter',
				options: ['Letter', 'Package']
			},
			{
				key: `item${i + 1}Location`,
				type: 'dropdown',
				value: 'Augsburg',
				options: ['Augsburg', 'Muenchen']
			}
		]).flat();
	const [preset] = normalizePresets(
		[
			{
				fields: [
					{
						key: 'type',
						type: 'dropdown',
						value: 'worldTrigger',
						options: ['uiMinigame', 'worldTrigger'],
						children: {
							uiMinigame: [
								{
									key: 'minigame',
									type: 'dropdown',
									value: 'Decipher',
									options: ['Decipher', 'XRay']
								}
							],
							worldTrigger: [
								{
									key: 'minigame',
									type: 'dropdown',
									value: 'Sort',
									options: ['Potion', 'Sort'],
									children: {
										Sort: [
											{
												key: 'itemCount',
												type: 'dropdown',
												value: '1',
												options: ['1', '2', '3'],
												children: { 1: items(1), 2: items(2), 3: items(3) }
											}
										]
									}
								}
							]
						}
					}
				]
			}
		],
		LINE_KEYS
	);

	it('keeps the values of keys the new option brings too', () => {
		let fields = applyPreset([], preset);
		expect(fields.map((f) => f.key)).toEqual([
			'type',
			'minigame',
			'itemCount',
			'item1Type',
			'item1Location'
		]);
		fields = setDropdownValue(fields, 'itemCount', '2');
		fields = fields.map((f) => (f.key === 'item1Location' ? { ...f, value: 'Muenchen' } : f));
		fields = setDropdownValue(fields, 'itemCount', '3');
		expect(fields.find((f) => f.key === 'item1Location')?.value).toBe('Muenchen');
		expect(fields.map((f) => f.key)).toContain('item3Type');

		fields = setDropdownValue(fields, 'itemCount', '1');
		expect(fields.map((f) => f.key)).toEqual([
			'type',
			'minigame',
			'itemCount',
			'item1Type',
			'item1Location'
		]);
		expect(fields.find((f) => f.key === 'item1Location')?.value).toBe('Muenchen');
	});

	it('a key brought by another option gets that option’s definition', () => {
		const fields = setDropdownValue(applyPreset([], preset), 'type', 'uiMinigame');
		expect(fields).toEqual([
			expect.objectContaining({ key: 'type', value: 'uiMinigame' }),
			{ key: 'minigame', type: 'dropdown', value: 'Decipher', options: ['Decipher', 'XRay'] }
		]);
	});
});
