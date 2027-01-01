import { describe, expect, it } from 'vitest';
import {
  bboxIntersectsServiceArea,
  clampBboxToServiceArea,
  findProvinceForPoint,
  isInsideServiceArea,
  SERVICE_AREA_BBOX,
  SERVICE_AREA_POLYGONS,
  validatePointsInServiceArea,
} from './service-area';

describe('Bataan, Zambales, and Pampanga OSM province boundaries', () => {
  it('contains real polygons for Bataan, Zambales, Pampanga, and Olongapo HUC', () => {
    const names = SERVICE_AREA_POLYGONS.map((p) => p.name);
    expect(names).toEqual(['Bataan', 'Olongapo', 'Pampanga', 'Zambales']);
    expect(SERVICE_AREA_BBOX.south).toBeLessThan(14.5);
    expect(SERVICE_AREA_BBOX.north).toBeGreaterThan(15.5);
  });

  it('classifies key towns inside Bataan, Zambales, Olongapo, and Pampanga accurately', () => {
    expect(findProvinceForPoint(14.8289, 120.3147)?.provinceGroup).toBe('Zambales'); // RSHS III / Kalayaan
    expect(findProvinceForPoint(14.822, 120.282)?.provinceGroup).toBe('Zambales'); // Subic Bay Freeport
    expect(findProvinceForPoint(15.327, 119.978)?.provinceGroup).toBe('Zambales'); // Iba
    expect(findProvinceForPoint(14.676, 120.5361)?.provinceGroup).toBe('Bataan'); // Balanga
    expect(findProvinceForPoint(14.4328, 120.4856)?.provinceGroup).toBe('Bataan'); // Mariveles
    expect(findProvinceForPoint(14.8777, 120.4633)?.provinceGroup).toBe('Bataan'); // Dinalupihan
    expect(findProvinceForPoint(15.0286, 120.6898)?.provinceGroup).toBe('Pampanga'); // San Fernando
    expect(findProvinceForPoint(15.145, 120.5887)?.provinceGroup).toBe('Pampanga'); // Angeles City
  });

  it('rejects coordinates and bounding boxes outside the tri-province borders', () => {
    expect(isInsideServiceArea(14.5995, 120.9842)).toBe(false); // Manila
    expect(isInsideServiceArea(14.8527, 120.816)).toBe(false); // Bulacan
    expect(isInsideServiceArea(15.4865, 120.5986)).toBe(false); // Tarlac
    expect(isInsideServiceArea(35.6619, 139.7016)).toBe(false); // Tokyo

    const check = validatePointsInServiceArea([
      { lat: 14.8289, lng: 120.3147 },
      { lat: 14.5995, lng: 120.9842 },
    ]);
    expect(check.valid).toBe(false);
    expect(check.invalidIndex).toBe(1);

    expect(
      bboxIntersectsServiceArea({ south: 35.6, west: 139.6, north: 35.7, east: 139.8 }),
    ).toBe(false);
    expect(
      clampBboxToServiceArea({ south: 35.6, west: 139.6, north: 35.7, east: 139.8 }),
    ).toBeNull();

    const clipped = clampBboxToServiceArea({
      south: 14.5,
      west: 120.5,
      north: 15.1,
      east: 121.2,
    });
    expect(clipped).not.toBeNull();
    expect(clipped!.east).toBe(SERVICE_AREA_BBOX.east);
  });
});
