import { describe, expect, it } from 'vitest';
import { insideCourt, NET_Y, opposite, serviceCourt, spot } from '../../src/domain/court';

describe('terrain', () => {
  it('situe un point : moitié, colonne et distance au filet', () => {
    expect(spot({ x: 100, y: 400 })).toEqual({ end: 'near', col: 'left', depth: 270 });
    expect(spot({ x: 500, y: 900 })).toEqual({ end: 'far', col: 'right', depth: 230 });
    expect(spot({ x: 305, y: NET_Y }).end).toBe('far');
  });

  it('reconnaît un point sur le terrain, avec une marge', () => {
    expect(insideCourt({ x: 300, y: 600 })).toBe(true);
    expect(insideCourt({ x: -50, y: 600 })).toBe(false);
    expect(insideCourt({ x: -50, y: 600 }, 100)).toBe(true);
  });

  it('sert depuis la case droite quand le score est pair', () => {
    expect(serviceCourt(0)).toBe('right');
    expect(serviceCourt(7)).toBe('left');
    expect(serviceCourt(14)).toBe('right');
  });

  it('inverse la colonne', () => {
    expect(opposite('left')).toBe('right');
    expect(opposite('right')).toBe('left');
  });
});
