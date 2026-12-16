/**
 * DevHut URL & Email Validator Utility
 *
 * Ensures all external URLs and links rendered on the portfolio are strictly validated,
 * sanitized, and free from malicious schemes (e.g. javascript:, data:).
 */

export function isValidUrl(urlString, allowMailto = false) {
    if (!urlString || typeof urlString !== 'string') return false;
    const trimmed = urlString.trim();

    // Explicitly reject dangerous executable or data schemes
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
        return false;
    }

    if (allowMailto && lower.startsWith('mailto:')) {
        const emailPart = trimmed.slice(7).split('?')[0];
        return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(emailPart);
    }

    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

export function sanitizeUrl(urlString, fallback = '#') {
    if (isValidUrl(urlString, true)) {
        return urlString.trim();
    }
    return fallback;
}

export function isValidEmail(email) {
    if (!email || typeof email !== 'string') return false;
    return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim());
}
