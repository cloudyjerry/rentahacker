interface Env {
	ASSETS: { fetch: (request: Request) => Promise<Response> };
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const isHttp = url.protocol === 'http:';
		const isWww = url.hostname === 'www.rentahacker.com';

		if (isHttp || isWww) {
			url.protocol = 'https:';
			if (isWww) {
				url.hostname = 'rentahacker.com';
			}
			return Response.redirect(url.toString(), 301);
		}

		return env.ASSETS.fetch(request);
	},
};
