/* eslint-disable no-restricted-syntax */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { bingGeocode, googleGeocode } from '$lib/geocoder';

const mockGetBoundsCache = vi.fn();

const mockStaticEnv = vi.hoisted(() => ({
	PRIVATE_OBA_GEOCODER_PROVIDER: 'google'
}));

vi.mock('$env/static/private', () => ({
	get PRIVATE_OBA_GEOCODER_PROVIDER() {
		return mockStaticEnv.PRIVATE_OBA_GEOCODER_PROVIDER;
	}
}));

vi.mock('$env/dynamic/private', () => ({
	env: { PRIVATE_OBA_GEOCODER_API_KEY: 'test-key' }
}));

vi.mock('$lib/serverCache.js', () => ({
	getBoundsCache: (...args) => mockGetBoundsCache(...args)
}));

vi.mock('$lib/geocoder', () => ({
	googleGeocode: vi.fn(),
	bingGeocode: vi.fn()
}));

const { GET } = await import('../../routes/api/oba/geocode-location/+server.js');

describe('geocode-location endpoint', () => {
	const bounds = { north: 48, south: 47, east: -122, west: -123 };
	const location = { name: 'Seattle' };

	beforeEach(() => {
		vi.clearAllMocks();
		mockStaticEnv.PRIVATE_OBA_GEOCODER_PROVIDER = 'google';
		mockGetBoundsCache.mockReturnValue(bounds);
		googleGeocode.mockResolvedValue(location);
		bingGeocode.mockResolvedValue(location);
	});

	function makeRequest(query) {
		return GET({
			url: new URL(`http://localhost/api/oba/geocode-location?query=${encodeURIComponent(query)}`)
		});
	}

	it('uses Google when the provider is google', async () => {
		const response = await makeRequest('Seattle');

		expect(await response.json()).toEqual({ location });
		expect(googleGeocode).toHaveBeenCalledWith({ apiKey: 'test-key', query: 'Seattle', bounds });
		expect(bingGeocode).not.toHaveBeenCalled();
	});

	it('uses Bing when the provider is bing', async () => {
		mockStaticEnv.PRIVATE_OBA_GEOCODER_PROVIDER = 'bing';

		const response = await makeRequest('Seattle');

		expect(await response.json()).toEqual({ location });
		expect(bingGeocode).toHaveBeenCalledWith({ apiKey: 'test-key', query: 'Seattle', bounds });
		expect(googleGeocode).not.toHaveBeenCalled();
	});

	it.each(['gogle', '', undefined])(
		'returns an error when the provider is %j',
		async (provider) => {
			mockStaticEnv.PRIVATE_OBA_GEOCODER_PROVIDER = provider;

			await expect(makeRequest('Seattle')).rejects.toMatchObject({
				status: 500,
				body: { details: 'Invalid geocoding provider' }
			});

			expect(googleGeocode).not.toHaveBeenCalled();
			expect(bingGeocode).not.toHaveBeenCalled();
		}
	);
});
