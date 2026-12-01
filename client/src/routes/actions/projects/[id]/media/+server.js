import { backendFetch, forward } from '$lib/server/backend';

/** Upload an image or sound (multipart `file`); resolves with `{ id, name, type, size }`. */
export const POST = async (event) => {
	const project = encodeURIComponent(event.params.id);
	return forward(
		await backendFetch(event, `/projects/${project}/media/`, {
			method: 'POST',
			raw: await event.request.arrayBuffer(),
			contentType: event.request.headers.get('content-type') ?? ''
		})
	);
};
