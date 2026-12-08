import { describe, expect, it } from 'vitest';
import {
  getContainmentChildEntityId,
  getFactionColorHex,
  insertPolygonVertex,
  latLngToNorm,
  normToLatLng,
  removePolygonVertex,
} from '@/lib/atlas/helpers';

describe('atlas helpers', () => {
  describe('normToLatLng and latLngToNorm', () => {
    it('maps top-left (0, 0) to [1000, 0] and bottom-right (1000, 1000) to [0, 1000]', () => {
      expect(normToLatLng(0, 0)).toEqual([1000, 0]);
      expect(normToLatLng(1000, 1000)).toEqual([0, 1000]);
    });

    it('roundtrips normalized coordinates accurately', () => {
      const latLng = normToLatLng(250, 750);
      expect(latLng).toEqual([250, 250]);
      expect(latLngToNorm(latLng[0], latLng[1])).toEqual({
        xNorm: 250,
        yNorm: 750,
      });

      const arbitrary = normToLatLng(642.5, 188.25);
      expect(arbitrary).toEqual([811.75, 642.5]);
      expect(latLngToNorm(arbitrary[0], arbitrary[1])).toEqual({
        xNorm: 642.5,
        yNorm: 188.25,
      });
    });

    it('clamps out-of-bounds coordinates to [0, 1000]', () => {
      expect(normToLatLng(-50, 1200)).toEqual([0, 0]);
      expect(normToLatLng(1500, -10)).toEqual([1000, 1000]);

      expect(latLngToNorm(1500, -25)).toEqual({ xNorm: 0, yNorm: 0 });
      expect(latLngToNorm(-300, 1400)).toEqual({ xNorm: 1000, yNorm: 1000 });
    });
  });

  describe('insertPolygonVertex and removePolygonVertex', () => {
    it('inserts a vertex immutably and clamps coordinates to [0, 1000]', () => {
      const original: Array<[number, number]> = [
        [100, 100],
        [300, 100],
        [200, 300],
      ];

      const updated = insertPolygonVertex(original, 1, [200, 1200]);
      expect(updated).toEqual([
        [100, 100],
        [200, 1000],
        [300, 100],
        [200, 300],
      ]);
      expect(original).toHaveLength(3);
    });

    it('enforces minimum 3 vertices for polygons', () => {
      const square: Array<[number, number]> = [
        [100, 100],
        [300, 100],
        [300, 300],
        [100, 300],
      ];

      const triangle = removePolygonVertex(square, 1, 'polygon');
      expect(triangle).toEqual([
        [100, 100],
        [300, 300],
        [100, 300],
      ]);

      const blocked = removePolygonVertex(triangle, 0, 'polygon');
      expect(blocked).toEqual(triangle);
      expect(blocked).not.toBe(triangle);
    });

    it('enforces minimum 2 vertices for routes', () => {
      const route3: Array<[number, number]> = [
        [100, 100],
        [200, 200],
        [300, 300],
      ];

      const route2 = removePolygonVertex(route3, 1, 'route');
      expect(route2).toEqual([
        [100, 100],
        [300, 300],
      ]);

      const blocked = removePolygonVertex(route2, 0, 'route');
      expect(blocked).toEqual(route2);
      expect(blocked).not.toBe(route2);
    });
  });

  describe('getFactionColorHex', () => {
    it('returns default palette colors for known faction keys', () => {
      expect(getFactionColorHex('vermelho')).toBe('#dc2626');
      expect(getFactionColorHex('azul')).toBe('#2563eb');
      expect(getFactionColorHex('amarelo')).toBe('#d97706');
      expect(getFactionColorHex('verde')).toBe('#16a34a');
      expect(getFactionColorHex('neutro')).toBe('#6b7280');
    });

    it('prefers custom world palette and falls back to neutro for unknown keys', () => {
      const customPalette = {
        vermelho: { label: 'Império', hex: '#991b1b' },
        neutro: { label: 'Neutro', hex: '#475569' },
      };

      expect(getFactionColorHex('vermelho', customPalette)).toBe('#991b1b');
      expect(getFactionColorHex('desconhecido', customPalette)).toBe('#475569');
      expect(getFactionColorHex('desconhecido')).toBe('#6b7280');
    });
  });

  describe('getContainmentChildEntityId', () => {
    it('accepts located_in, part_of, capital_of (toEntityId=parent) and contains (fromEntityId=parent) while rejecting non-containment relations', () => {
      expect(
        getContainmentChildEntityId(
          {
            fromEntityId: 'ent-turnarus',
            toEntityId: 'ent-blackwood',
            relationType: 'located_in',
          },
          'ent-blackwood'
        )
      ).toBe('ent-turnarus');

      expect(
        getContainmentChildEntityId(
          {
            fromEntityId: 'ent-district',
            toEntityId: 'ent-blackwood',
            relationType: 'part_of',
          },
          'ent-blackwood'
        )
      ).toBe('ent-district');

      expect(
        getContainmentChildEntityId(
          {
            fromEntityId: 'ent-capital',
            toEntityId: 'ent-blackwood',
            relationType: 'capital_of',
          },
          'ent-blackwood'
        )
      ).toBe('ent-capital');

      expect(
        getContainmentChildEntityId(
          {
            fromEntityId: 'ent-blackwood',
            toEntityId: 'ent-oatgrave',
            relationType: 'contains',
          },
          'ent-blackwood'
        )
      ).toBe('ent-oatgrave');

      expect(
        getContainmentChildEntityId(
          {
            fromEntityId: 'ent-rival',
            toEntityId: 'ent-blackwood',
            relationType: 'rival_of',
          },
          'ent-blackwood'
        )
      ).toBeNull();

      expect(
        getContainmentChildEntityId(
          {
            fromEntityId: 'ent-ally',
            toEntityId: 'ent-blackwood',
            relationType: 'ally_of',
          },
          'ent-blackwood'
        )
      ).toBeNull();
    });
  });
});
