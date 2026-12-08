/** Whether `hostname` is YouTube's: `youtube.com` or a subdomain (`www.`, `m.`, `music.`…). */
export function isYouTubeHost(hostname: string = location.hostname): boolean {
  return hostname === "youtube.com" || hostname.endsWith(".youtube.com");
}
