/** Détection de plateforme (iPhone/iPad) et du mode « application installée ». */

export function detectIos(userAgent: string, platform: string, touchPoints: number): boolean {
  if (/iphone|ipad|ipod/i.test(userAgent)) return true;
  // iPadOS se présente comme un Mac, mais avec un écran tactile.
  return platform === 'MacIntel' && touchPoints > 1;
}

export const isIos = () => detectIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints ?? 0);

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone);
}
