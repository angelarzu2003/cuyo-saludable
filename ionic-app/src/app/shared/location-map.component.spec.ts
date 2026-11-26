import { tileView } from './location-map.component';

describe('tileView (mapa de OpenStreetMap)', () => {
  it('ubica Lima en la tesela correcta a zoom 16 (proyección Web Mercator)', () => {
    const view = tileView(-12.046374, -77.042793, 20);

    expect(view.tileX).toBe(18742);
    expect(view.tileY).toBe(34977); // verificado con la fórmula de la wiki de OSM (asinh)
    expect(view.tiles[4].url).toBe('https://tile.openstreetmap.org/16/18742/34977.png');
  });

  it('arma una cuadrícula de 3x3 teselas con el punto en la tesela central', () => {
    const view = tileView(24.0277, -104.6532, 20);

    expect(view.tiles).toHaveLength(9);
    expect(view.pointX).toBeGreaterThanOrEqual(256);
    expect(view.pointX).toBeLessThan(512);
    expect(view.pointY).toBeGreaterThanOrEqual(256);
    expect(view.pointY).toBeLessThan(512);
  });

  it('el círculo de precisión crece con la imprecisión, con un mínimo visible', () => {
    expect(tileView(0, 0, 100).accuracyRadius).toBeGreaterThan(tileView(0, 0, 50).accuracyRadius);
    expect(tileView(0, 0, 1).accuracyRadius).toBe(10);
  });
});
