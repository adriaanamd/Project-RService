import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class GoogleMapsLoaderService {
  private loadPromise: Promise<boolean> | null = null;

  hasApiKey(): boolean {
    return Boolean(environment.googleMapsApiKey?.trim());
  }

  load(): Promise<boolean> {
    if (!this.hasApiKey() || typeof document === 'undefined') {
      return Promise.resolve(false);
    }
    if ((window as unknown as { google?: { maps?: unknown } }).google?.maps) {
      return Promise.resolve(true);
    }
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = new Promise<boolean>((resolve) => {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(environment.googleMapsApiKey)}`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
    return this.loadPromise;
  }
}
