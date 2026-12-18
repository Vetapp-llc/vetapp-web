import { isIP } from "node:net";

// Enable only behind an ingress which overwrites this header on every request.
// The API independently verifies the proxy peer against TRUSTED_PROXY_CIDRS.
export function forwardedPeer(request: Request): Record<string, string> {
  const key = process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  if (!key) return {};
  const ip = request.headers.get(key)?.trim();
  if (!ip || !isIP(ip)) throw new Error("Missing trusted client address");
  return { "X-Forwarded-For": ip };
}
