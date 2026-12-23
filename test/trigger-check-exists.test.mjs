/**
 * Offline tests for SkuIoTrigger checkExists: only a 404 means the stored
 * subscription is gone.
 *
 * Runs against the COMPILED output — execute `npm run build` first.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import { SkuIoTrigger } from '../dist/nodes/SkuIo/SkuIoTrigger.node.js';

const { NodeApiError } = createRequire(import.meta.url)('n8n-workflow');

const node = { id: 'n1', name: 'SKU.io Trigger', type: 'n8n-nodes-sku-io.skuIoTrigger', typeVersion: 1, position: [0, 0], parameters: {} };
const url = 'https://n8n.example/webhook/1';

const httpError = (status) =>
	Object.assign(new Error(`Request failed with status code ${status}`), {
		isAxiosError: true,
		status,
		response: { status, data: { message: 'nope' } },
	});

function run(respond) {
	const staticData = { webhookId: 7, webhookSecret: 's3cret' };
	const context = {
		getWorkflowStaticData: () => staticData,
		getNodeWebhookUrl: () => url,
		getNode: () => node,
		getCredentials: async () => ({ baseUrl: 'https://app.sku.io' }),
		helpers: { httpRequestWithAuthentication: async () => respond() },
	};
	return { staticData, result: new SkuIoTrigger().webhookMethods.default.checkExists.call(context) };
}

const fail = (error) => () => {
	// The n8n request helper hands the node a NodeApiError, not the raw error.
	throw new NodeApiError(node, error);
};

describe('SkuIoTrigger checkExists', () => {
	it('reports an active subscription as existing', async () => {
		const { result } = run(() => ({ data: { id: 7, is_active: true, target_url: url } }));
		assert.equal(await result, true);
	});

	it('forgets the subscription on a 404', async () => {
		const { staticData, result } = run(fail(httpError(404)));
		assert.equal(await result, false);
		assert.deepEqual(staticData, {});
	});

	const failures = [401, 403, 500, 503].map((status) => [String(status), httpError(status)]);
	failures.push(['network', Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })]);

	for (const [name, error] of failures) {
		it(`rethrows a ${name} failure as NodeApiError and keeps the stored subscription`, async () => {
			const { staticData, result } = run(fail(error));
			await assert.rejects(result, NodeApiError);
			assert.deepEqual(staticData, { webhookId: 7, webhookSecret: 's3cret' });
		});
	}
});
