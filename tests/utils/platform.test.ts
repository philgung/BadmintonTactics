import { describe, expect, it } from 'vitest';
import { detectIos } from '../../src/utils/platform';

describe('détection iOS', () => {
  it('reconnaît iPhone et iPad', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
    expect(detectIos(iphone, 'iPhone', 5)).toBe(true);
    // iPadOS se présente comme un Mac mais reste tactile
    const ipadOs = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
    expect(detectIos(ipadOs, 'MacIntel', 5)).toBe(true);
  });

  it('ne confond pas avec un Mac, Windows ou Android', () => {
    expect(detectIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
    expect(detectIos('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 0)).toBe(false);
    expect(detectIos('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120 Mobile', 'Linux armv8l', 5)).toBe(false);
  });
});
