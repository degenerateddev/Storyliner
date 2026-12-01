import { backendFetch, forward } from '$lib/server/backend';

/** @param {{ params: { id: string, mediaId: string } }} event */
const path = ({ params }) =>
	`/projects/${encodeURIComponent(params.id)}/media/${encodeURIComponent(params.mediaId)}/`;

/** The file itself, streamed from the API (used for previews and exports). */
export const GET = async (event) => {
	const response = await backendFetch(event, path(event));
	if (!response.ok) return forward(response);
	const headers = new Headers();
	for (const name of ['content-type', 'content-length', 'cache-control']) {
		const value = response.headers.get(name);
		if (value) headers.set(name, value);
	}
	return new Response(response.body, { status: response.status, headers });
};

export const DELETE = async (event) =>
	forward(await backendFetch(event, path(event), { method: 'DELETE' }));
