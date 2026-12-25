export type Device = 'linux' | 'windows' | 'macos' | 'phone';

/**
 * What the visitor is on, from userAgentData.platform, then navigator.platform, then the user agent. Phones and tablets
 * have no use for an install command; an iPad calls itself a Mac but has touch points. ChromeOS and the unknown are Linux.
 * It is also written into the page as it stands (toString), to run before the first paint, so it uses nothing from outside.
 */
export function detect(): Device {
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  const ua = n.userAgent;
  const platform = n.userAgentData?.platform || n.platform || ua;
  if (/android|iphone|ipad|ipod|mobi/i.test(ua) || /^(android|ios|iphone|ipad)/i.test(platform)) return 'phone';
  if (/^win|windows/i.test(platform)) return 'windows';
  if (/^mac|macintosh/i.test(platform)) return n.maxTouchPoints > 1 ? 'phone' : 'macos';
  return 'linux';
}
