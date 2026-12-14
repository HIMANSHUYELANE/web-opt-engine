const dns = require('dns').promises;
const { URL } = require('url');

/**
 * Validates whether a URL is safe from SSRF attacks.
 * Resolves the URL host to IP and checks against private/local ranges.
 * @param {string} urlString 
 * @returns {Promise<{safe: boolean, reason?: string, resolvedIp?: string}>}
 */
async function isSafeUrl(urlString) {
  try {
    if (!urlString) {
      return { safe: false, reason: 'URL is required.' };
    }

    const parsedUrl = new URL(urlString);
    
    // Protocol lock
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return { safe: false, reason: 'Only HTTP and HTTPS protocols are allowed.' };
    }

    const hostname = parsedUrl.hostname;
    
    if (!hostname) {
      return { safe: false, reason: 'Invalid host name.' };
    }

    // Direct check for loopback strings before dns lookup
    if (hostname.toLowerCase() === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
      return { safe: false, reason: 'URL resolves to localhost (loopback).' };
    }

    // Resolve hostname to IP
    let addresses = [];
    try {
      // Try resolving A/AAAA records
      addresses = await dns.resolve(hostname);
    } catch (resolveError) {
      try {
        // Fallback to OS resolver (lookup)
        const lookup = await dns.lookup(hostname, { all: true });
        addresses = lookup.map(l => l.address);
      } catch (lookupError) {
        return { safe: false, reason: `Failed to resolve host "${hostname}": ${lookupError.message}` };
      }
    }

    if (!addresses || addresses.length === 0) {
      return { safe: false, reason: `Host "${hostname}" resolved to no IP addresses.` };
    }

    // Check all resolved addresses
    for (const ip of addresses) {
      if (isPrivateIp(ip)) {
        return { safe: false, reason: `Access denied: host resolves to private/loopback IP address (${ip}).` };
      }
    }

    return { safe: true, resolvedIp: addresses[0] };
  } catch (error) {
    return { safe: false, reason: `Invalid URL format or parsing error: ${error.message}` };
  }
}

/**
 * Checks if an IP address belongs to loopback, private or local subnets.
 * Supports IPv4 and IPv6.
 * @param {string} ip 
 * @returns {boolean}
 */
function isPrivateIp(ip) {
  const cleanIp = ip.replace(/^\[|\]$/g, '').trim();

  // 1. IPv4 Validation & Range Check
  const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const ipv4Match = cleanIp.match(ipv4Regex);
  if (ipv4Match) {
    const [, o1, o2, o3, o4] = ipv4Match.map(Number);
    if (o1 > 255 || o2 > 255 || o3 > 255 || o4 > 255) return true; // Malformed IP

    // Loopback: 127.0.0.0/8
    if (o1 === 127) return true;

    // Private network: 10.0.0.0/8
    if (o1 === 10) return true;

    // Private network: 172.16.0.0/12
    if (o1 === 172 && (o2 >= 16 && o2 <= 31)) return true;

    // Private network: 192.168.0.0/16
    if (o1 === 192 && o2 === 168) return true;

    // Link-local / AWS metadata / GCP metadata: 169.254.0.0/16
    if (o1 === 169 && o2 === 254) return true;

    // Local host: 0.0.0.0/8
    if (o1 === 0) return true;

    // Multicast/Reserved: 224.0.0.0/4 and 240.0.0.0/4
    if (o1 >= 224) return true;
  }

  // 2. IPv6 Range Check
  if (cleanIp.includes(':')) {
    const lowerIp = cleanIp.toLowerCase();

    // Loopback: ::1
    if (lowerIp === '::1' || lowerIp === '0:0:0:0:0:0:0:1') return true;

    // Unique Local Address (ULA): fc00::/7
    if (lowerIp.startsWith('fc') || lowerIp.startsWith('fd')) return true;

    // Link-local: fe80::/10
    if (
      lowerIp.startsWith('fe8') ||
      lowerIp.startsWith('fe9') ||
      lowerIp.startsWith('fea') ||
      lowerIp.startsWith('feb')
    ) {
      return true;
    }

    // Unspecified: ::
    if (lowerIp === '::' || lowerIp === '0:0:0:0:0:0:0:0') return true;
  }

  return false;
}

module.exports = {
  isSafeUrl,
  isPrivateIp
};
