export const APP_NAME = 'Open Glucose Bridge Sync';
export const APP_VERSION = '0.01';

// This UTM-tagged URL lets Uniworld measure app-originated visits without tracking users inside the app.
export const UNIWORLD_URL =
  'https://www.uniworldtechnologies.com/?utm_source=open_glucose_bridge_sync&utm_medium=mobile_app&utm_campaign=open_source_footer&utm_content=visit_uniworld';

export const UNIWORLD_CONTACT_URL = 'https://www.uniworldtechnologies.com/contact-us.html';

// Open-source note: this key stores only the local acceptance flag. Never store Libre credentials,
// tokens, or health readings in AsyncStorage under this or any other key.
export const TERMS_ACCEPTED_KEY = 'open-glucose-bridge-sync.terms.accepted.v0.01';

export const themeModes = ['system', 'light', 'dark'] as const;

export type ThemeMode = (typeof themeModes)[number];
