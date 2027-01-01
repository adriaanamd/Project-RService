import { VITE_ENV } from './vite-env.generated';

const runtimeApiBaseUrl =
  (globalThis as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL ??
  (import.meta as { env?: Record<string, string> }).env?.['VITE_API_BASE_URL'] ??
  VITE_ENV.VITE_API_BASE_URL;

export const environment = {
  production: false,
  apiBaseUrl: runtimeApiBaseUrl.replace(/\/+$/, ''),
  supabaseUrl: 'https://vnftizxdjclywqqxfodl.supabase.co',
  supabaseAnonKey: 'sb_publishable_ThV-ZfdRirB8mqgBQDMkDA_Pinh6yPS',
  googleMapsApiKey: VITE_ENV.GOOGLE_MAPS_API_KEY,
  rshs3Center: { lat: 14.8289, lng: 120.3147 },
  locationIntervalMs: 10000,
  locationStaleMs: 60000,
};
