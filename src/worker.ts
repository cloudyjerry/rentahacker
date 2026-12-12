interface Env {
	ASSETS: { fetch: (request: Request) => Promise<Response> };
	INQUIRY_WEBHOOK_URL?: string;
}

interface InquiryPayload {
	email?: unknown;
	scope?: unknown;
	concern?: unknown;
	targetUrl?: unknown;
	notes?: unknown;
	website?: unknown;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body: Record<string, unknown>, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'no-store',
		},
	});
}

function cleanString(value: unknown, maxLen: number): string {
	return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);

		if (url.hostname === 'www.rentahacker.com') {
			url.hostname = 'rentahacker.com';
			return Response.redirect(url.toString(), 301);
		}

		if (url.pathname === '/api/inquiry') {
			if (request.method !== 'POST') {
				return json({ ok: false, message: 'Method not allowed.' }, 405);
			}

			let payload: InquiryPayload;
			try {
				payload = (await request.json()) as InquiryPayload;
			} catch {
				return json({ ok: false, message: 'Invalid JSON request body.' }, 400);
			}

			// Honeypot: silently accept bot submissions without logging
			if (cleanString(payload.website, 100)) {
				return json({ ok: true, message: 'Request received.' });
			}

			const email = cleanString(payload.email, 254);
			const scope = cleanString(payload.scope, 64) || 'unspecified';
			const concern = cleanString(payload.concern, 64) || 'unspecified';
			const targetUrl = cleanString(payload.targetUrl, 500);
			const notes = cleanString(payload.notes, 1200);

			if (!EMAIL_RE.test(email)) {
				return json({ ok: false, message: 'Please provide a valid email address.' }, 400);
			}

			if (targetUrl) {
				try {
					const parsed = new URL(targetUrl);
					if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
						return json({ ok: false, message: 'URL must start with https:// or http://.' }, 400);
					}
				} catch {
					return json({ ok: false, message: 'Please provide a valid URL or leave it blank.' }, 400);
				}
			}

			const record = {
				type: 'audit_inquiry',
				receivedAt: new Date().toISOString(),
				email,
				scope,
				concern,
				targetUrl: targetUrl || null,
				notes: notes || null,
				country: request.headers.get('cf-ipcountry') || null,
			};

			// Captured in Cloudflare Workers Observability Logs
			console.log(JSON.stringify(record));

			// Optional forwarding to Slack, Discord, or webhook endpoint via Worker Secret
			if (env.INQUIRY_WEBHOOK_URL) {
				try {
					await fetch(env.INQUIRY_WEBHOOK_URL, {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({
							text: `New RentAHacker inquiry (${scope} / ${concern}) from ${email}${targetUrl ? ` — ${targetUrl}` : ''}`,
							inquiry: record,
						}),
					});
				} catch (err) {
					console.error('Webhook forward failed:', err);
				}
			}

			return json({
				ok: true,
				message: 'Request received. We will review your scope and follow up by email.',
			});
		}

		return env.ASSETS.fetch(request);
	},
};
