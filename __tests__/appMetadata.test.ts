/// <reference types="jest" />

import { APP_NAME, APP_VERSION, TERMS_ACCEPTED_KEY, UNIWORLD_CONTACT_URL, UNIWORLD_URL, themeModes } from '../src/appMetadata';

describe('app metadata', () => {
  it('uses the public app name consistently', () => {
    expect(APP_NAME).toBe('Open Glucose Bridge Sync');
  });

  it('keeps the display version at the agreed prototype version', () => {
    expect(APP_VERSION).toBe('0.01');
  });

  it('uses a versioned consent key so future terms changes can be re-accepted', () => {
    expect(TERMS_ACCEPTED_KEY).toContain('v0.01');
  });

  it('tracks Uniworld footer visits through UTM parameters', () => {
    const url = new URL(UNIWORLD_URL);

    expect(url.hostname).toBe('www.uniworldtechnologies.com');
    expect(url.searchParams.get('utm_source')).toBe('open_glucose_bridge_sync');
    expect(url.searchParams.get('utm_medium')).toBe('mobile_app');
    expect(url.searchParams.get('utm_campaign')).toBe('open_source_footer');
    expect(url.searchParams.get('utm_content')).toBe('visit_uniworld');
  });

  it('keeps the contact URL on the Uniworld domain', () => {
    expect(new URL(UNIWORLD_CONTACT_URL).hostname).toBe('www.uniworldtechnologies.com');
  });

  it('offers system, light, and dark theme choices', () => {
    expect(themeModes).toEqual(['system', 'light', 'dark']);
  });
});
