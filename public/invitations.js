const vpnIP = "http://10.77.0.1:18081/";

function piName(url) {
  return (
    typeof url === "string" &&
    /^http:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.home\.arpa\/$/.test(url)
  );
}

function gameOrigin(value) {
  if (typeof value !== "string" || value.length > 259) return null;
  try {
    const url = new URL(value);
    if (
      !/^https?:$/.test(url.protocol) ||
      value !== url.origin + "/" ||
      url.host.length > 250 ||
      url.port === "0" ||
      /^(localhost\.?|127\..*|0\.0\.0\.0|\[::1?\]|10\.77\.0\.1)$/.test(url.hostname)
    ) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Keep only the public game origins. In particular, do not expose settings
// or links for other services through the game proxy.
export function shareLinks(data) {
  const dns = piName(data?.dns) ? data.dns : null;
  // Only the hub knows whether the LAN proxy routes this name to the game.
  // A VPN name alone can be unusable on Wi-Fi, especially on port 8080.
  const shared = piName(data?.shared) && (!dns || data.shared === dns) ? data.shared : null;
  return {
    lan: gameOrigin(data?.lan),
    shared,
    https: shared && data.https === shared.replace("http:", "https:") ? data.https : null,
    dns,
    ip: data?.ip === vpnIP ? vpnIP : null,
  };
}

// Build a fresh player URL for each route. Never reuse the browser query,
// fragment, session token or credentials in an invitation.
export function invitations({ code, addresses = [] }, origin, links = {}) {
  const page = new URL(origin);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(page.hostname);
  const local = [];
  if (loopback) {
    for (const address of addresses) {
      // The tunnel adapter serves the game on a different port.
      if (address === "10.77.0.1") continue;
      const url = new URL(page.origin);
      url.hostname = address;
      local.push(url);
    }
  }
  const current = page.origin + "/";
  const usingName = piName(current) && !links.shared && current !== links.lan;
  const dns = links.dns || (usingName ? current : null);
  const ip = links.ip || (usingName || current === vpnIP ? vpnIP : null);
  const fallback = loopback ? links.lan || local[0] || current : current;
  // Preserve the host's protocol. HTTP guests may not trust the private CA.
  const automatic = (page.protocol === "https:" ? links.https : links.shared) || fallback;
  const options = [];
  function add(id, label, base) {
    const url = new URL("/", base);
    url.searchParams.set("room", code);
    options.push({ id, label, link: url.href });
  }
  add("auto", "Automatisch", automatic);
  if (links.shared) add("shared", "LAN + VPN", links.shared);
  if (links.https) add("https", "LAN + VPN · HTTPS", links.https);
  if (links.lan && (links.shared || dns || ip || current !== links.lan))
    add("lan", "Heimnetz", links.lan);
  if (!loopback && automatic !== current && ![links.lan, dns, ip].includes(current))
    add("current", "Diese Adresse", current);
  for (const url of local) {
    if (url.href !== links.lan && (local.length > 1 || links.lan || links.shared || dns || ip))
      add(url.hostname, url.hostname, url);
  }
  if (dns) add("dns", "VPN · Name", dns);
  if (ip) add("ip", "VPN · IP", ip);
  return options;
}
