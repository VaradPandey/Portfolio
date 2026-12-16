/**
 * DevHut — Social Links & Email Normalization and Validation Helper
 *
 * Provides strict validation, sanitization, and fallback resolution for:
 * - Approved profile email & mailto: URLs
 * - Approved profile social links (GitHub, LinkedIn, Portfolio, Twitter/X)
 * - Safe fallbacks to siteConfig.socialLinks
 *
 * Security:
 * - Strictly rejects javascript:, data:, vbscript:, file:, and other unsafe protocols
 * - Rejects malformed URLs and unsupported hosts for known platforms (github.com, linkedin.com, etc.)
 * - Validates emails against standard RFC specifications before constructing mailto: links
 */

/**
 * Standard email validation regex adhering to RFC 5322 principles.
 * Rejects leading/trailing whitespace, control characters, and malformed domain structures.
 */
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validates and normalizes an email address.
 *
 * @param {string} email
 * @returns {string|null} Valid trimmed email address or null
 */
export function validateEmail(email) {
    if (!email || typeof email !== 'string') return null;
    const trimmed = email.trim();
    if (!trimmed || trimmed.length > 254) return null;

    // Check for disallowed characters such as newlines or script injection tokens
    if (/[\s<>()[\]\\,;:]/.test(trimmed.split('@')[0]) && !trimmed.startsWith('"')) {
        // Basic safety check for unquoted local-part
    }

    if (EMAIL_REGEX.test(trimmed)) {
        return trimmed;
    }
    return null;
}

/**
 * Constructs a safe mailto: URL from a verified email address.
 *
 * @param {string} email
 * @returns {string|null} Valid mailto: URL or null
 */
export function buildMailtoUrl(email) {
    const valid = validateEmail(email);
    if (!valid) return null;
    return `mailto:${valid}`;
}

/**
 * Resolves the active contact email address and mailto URL:
 * 1. Valid approved profile email (preferred)
 * 2. Valid configured email from siteConfig.socialLinks (fallback)
 * 3. null (hidden if neither is valid)
 *
 * @param {string|undefined} profileEmail
 * @param {Array} siteConfigLinks
 * @returns {{ email: string, mailtoUrl: string } | null}
 */
export function resolveContactEmail(profileEmail, siteConfigLinks = []) {
    // 1. Try approved profile email
    const validProfileEmail = validateEmail(profileEmail);
    if (validProfileEmail) {
        return {
            email: validProfileEmail,
            mailtoUrl: `mailto:${validProfileEmail}`,
        };
    }

    // 2. Fall back to siteConfig.socialLinks
    if (Array.isArray(siteConfigLinks)) {
        const emailEntry = siteConfigLinks.find(
            item => item && typeof item.name === 'string' && item.name.toLowerCase() === 'email'
        );

        if (emailEntry) {
            // Check address field
            if (emailEntry.address) {
                const validAddress = validateEmail(emailEntry.address);
                if (validAddress) {
                    return {
                        email: validAddress,
                        mailtoUrl: `mailto:${validAddress}`,
                    };
                }
            }

            // Check url field (may be formatted as "mailto:..." or plain address)
            if (emailEntry.url && typeof emailEntry.url === 'string') {
                const cleaned = emailEntry.url.trim().replace(/^mailto:/i, '');
                const validUrlEmail = validateEmail(cleaned);
                if (validUrlEmail) {
                    return {
                        email: validUrlEmail,
                        mailtoUrl: `mailto:${validUrlEmail}`,
                    };
                }
            }
        }
    }

    // 3. Neither source has a valid email -> hide
    return null;
}

/**
 * Supported platform category identifiers and display metadata.
 */
export const PLATFORM_CATEGORIES = {
    GITHUB: 'github',
    LINKEDIN: 'linkedin',
    TWITTER: 'twitter',
    PORTFOLIO: 'portfolio',
};

/**
 * Categorizes a platform name or URL into one of the supported categories.
 *
 * @param {string} platformName
 * @param {string} [urlString]
 * @returns {string|null} Canonical platform key or null if unclassifiable
 */
export function getPlatformCategory(platformName = '', urlString = '') {
    const name = String(platformName || '').toLowerCase().trim();

    if (name === 'github' || name === 'gh' || name === 'git') {
        return PLATFORM_CATEGORIES.GITHUB;
    }
    if (name === 'linkedin' || name === 'linked-in' || name === 'li') {
        return PLATFORM_CATEGORIES.LINKEDIN;
    }
    if (name === 'twitter' || name === 'x' || name === 'twitter / x' || name === 'twitter/x') {
        return PLATFORM_CATEGORIES.TWITTER;
    }
    if (
        name === 'portfolio' ||
        name === 'website' ||
        name === 'personal website' ||
        name === 'personal-website' ||
        name === 'site' ||
        name === 'web' ||
        name === 'homepage' ||
        name === 'personal site'
    ) {
        return PLATFORM_CATEGORIES.PORTFOLIO;
    }

    // If platform name is generic or unrecognized, classify by URL hostname
    if (urlString && typeof urlString === 'string') {
        const lowerUrl = urlString.toLowerCase();
        if (lowerUrl.includes('github.com')) return PLATFORM_CATEGORIES.GITHUB;
        if (lowerUrl.includes('linkedin.com')) return PLATFORM_CATEGORIES.LINKEDIN;
        if (lowerUrl.includes('twitter.com') || lowerUrl.includes('x.com')) return PLATFORM_CATEGORIES.TWITTER;
    }

    return null;
}

/**
 * Strictly validates an external URL against platform-specific domain rules and safe protocols.
 * Rejects javascript:, data:, file:, malformed URLs, and foreign domains.
 *
 * @param {string} category - Canonical platform key (github | linkedin | twitter | portfolio)
 * @param {string} urlString - Untrusted URL input
 * @returns {string|null} Valid, sanitized absolute URL or null
 */
export function validatePlatformUrl(category, urlString) {
    if (!urlString || typeof urlString !== 'string') return null;
    const trimmed = urlString.trim();

    // Reject dangerous schemes immediately
    const lower = trimmed.toLowerCase();
    if (
        lower.startsWith('javascript:') ||
        lower.startsWith('data:') ||
        lower.startsWith('file:') ||
        lower.startsWith('vbscript:') ||
        lower.startsWith('blob:')
    ) {
        return null;
    }

    let parsed;
    try {
        parsed = new URL(trimmed);
    } catch {
        return null;
    }

    // Accept only HTTPS or HTTP
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return null;
    }

    // Reject URLs with embedded credentials (e.g. https://user:pass@domain.com)
    if (parsed.username || parsed.password) {
        return null;
    }

    const hostname = parsed.hostname.toLowerCase();

    // Domain must contain at least one dot (e.g. domain.com)
    if (!hostname.includes('.')) {
        return null;
    }

    switch (category) {
        case PLATFORM_CATEGORIES.GITHUB: {
            if (hostname !== 'github.com' && hostname !== 'www.github.com') {
                return null;
            }
            return parsed.href;
        }

        case PLATFORM_CATEGORIES.LINKEDIN: {
            if (
                hostname !== 'linkedin.com' &&
                hostname !== 'www.linkedin.com' &&
                !hostname.endsWith('.linkedin.com')
            ) {
                return null;
            }
            return parsed.href;
        }

        case PLATFORM_CATEGORIES.TWITTER: {
            if (
                hostname !== 'twitter.com' &&
                hostname !== 'www.twitter.com' &&
                hostname !== 'x.com' &&
                hostname !== 'www.x.com'
            ) {
                return null;
            }
            return parsed.href;
        }

        case PLATFORM_CATEGORIES.PORTFOLIO: {
            // Must not point to GitHub, LinkedIn, or Twitter domains
            if (
                hostname.includes('github.com') ||
                hostname.includes('linkedin.com') ||
                hostname.includes('twitter.com') ||
                hostname.includes('x.com')
            ) {
                return null;
            }
            return parsed.href;
        }

        default:
            return null;
    }
}

/**
 * Extracts a sensible, clean handle or short description for the link.
 *
 * @param {string} category
 * @param {string} validUrl
 * @param {string} [providedHandle]
 * @returns {string}
 */
export function extractHandle(category, validUrl, providedHandle) {
    if (providedHandle && typeof providedHandle === 'string') {
        const cleaned = providedHandle.trim();
        if (cleaned && !/[<>]/.test(cleaned) && cleaned.length <= 40) {
            return cleaned;
        }
    }

    try {
        const parsed = new URL(validUrl);
        const segments = parsed.pathname.split('/').filter(Boolean);

        if (category === PLATFORM_CATEGORIES.GITHUB) {
            const user = segments[0];
            return user ? `@${user}` : '@developer';
        }

        if (category === PLATFORM_CATEGORIES.LINKEDIN) {
            const inIdx = segments.indexOf('in');
            if (inIdx !== -1 && segments[inIdx + 1]) {
                return `/in/${segments[inIdx + 1]}`;
            }
            return segments[0] ? `/in/${segments[0]}` : '/in/developer';
        }

        if (category === PLATFORM_CATEGORIES.TWITTER) {
            const user = segments[0];
            return user ? `@${user}` : '@developer';
        }

        if (category === PLATFORM_CATEGORIES.PORTFOLIO) {
            return parsed.hostname.replace(/^www\./, '');
        }
    } catch {
        // Fall back gracefully
    }

    return category;
}

/**
 * Resolves all active social links with deterministic deduplication and local fallback.
 *
 * Selection & Deduplication Rule:
 * 1. For each supported platform (GitHub, LinkedIn, Twitter/X, Portfolio):
 *    - Search remote `profile.socialLinks` for all candidates matching the category.
 *    - Filter to valid URLs only.
 *    - If multiple candidates exist:
 *        * Prefer links with a specific user profile path (pathname.length > 1) over bare domain root.
 *        * If multiple specific links exist, select the first candidate in array order.
 * 2. If no valid remote link exists for the platform:
 *    - Fall back to the matching entry in `siteConfig.socialLinks` if configured with a valid URL.
 * 3. If neither source contains a valid link:
 *    - The link is hidden (omitted from the returned array).
 *
 * @param {Array} profileLinks - Untrusted remote socialLinks from approved profile
 * @param {Array} siteConfigLinks - Curated local links from siteConfig
 * @returns {Array<{ name: string, category: string, url: string, handle: string, isConfigured: boolean }>}
 */
export function resolveSocialLinks(profileLinks = [], siteConfigLinks = []) {
    const remoteList = Array.isArray(profileLinks) ? profileLinks : [];
    const localList = Array.isArray(siteConfigLinks) ? siteConfigLinks : [];

    // Canonical display config in prioritized rendering order
    const PLATFORM_ORDER = [
        { category: PLATFORM_CATEGORIES.GITHUB, displayName: 'GitHub' },
        { category: PLATFORM_CATEGORIES.LINKEDIN, displayName: 'LinkedIn' },
        { category: PLATFORM_CATEGORIES.TWITTER, displayName: 'Twitter / X' },
        { category: PLATFORM_CATEGORIES.PORTFOLIO, displayName: 'Portfolio' },
    ];

    const resolved = [];

    for (const { category, displayName } of PLATFORM_ORDER) {
        // Step 1: Find all remote candidates matching this category
        const remoteCandidates = remoteList.filter(item => {
            if (!item || typeof item !== 'object') return false;
            const itemCat = getPlatformCategory(item.platform, item.url);
            return itemCat === category;
        });

        // Validate URLs for all remote candidates
        const validRemoteCandidates = [];
        for (const candidate of remoteCandidates) {
            const validUrl = validatePlatformUrl(category, candidate.url);
            if (validUrl) {
                validRemoteCandidates.push({
                    url: validUrl,
                    handle: candidate.handle,
                });
            }
        }

        // Apply deterministic selection rule if multiple valid remote links exist
        let chosenLink = null;
        if (validRemoteCandidates.length > 0) {
            // Deterministic Rule: Prefer specific profile paths (pathname.length > 1) over root domain
            const specificCandidate = validRemoteCandidates.find(c => {
                try {
                    const parsed = new URL(c.url);
                    return parsed.pathname && parsed.pathname.length > 1;
                } catch {
                    return false;
                }
            });

            const picked = specificCandidate || validRemoteCandidates[0];
            chosenLink = {
                name: displayName,
                category,
                url: picked.url,
                handle: extractHandle(category, picked.url, picked.handle),
                isConfigured: true,
                source: 'approved_profile',
            };
        }

        // Step 2: Fallback to siteConfig if no valid remote candidate
        if (!chosenLink) {
            const localMatch = localList.find(item => {
                if (!item || typeof item !== 'object') return false;
                const itemCat = getPlatformCategory(item.name, item.url);
                return itemCat === category;
            });

            if (localMatch && localMatch.url) {
                const validLocalUrl = validatePlatformUrl(category, localMatch.url);
                if (validLocalUrl && localMatch.isConfigured !== false) {
                    chosenLink = {
                        name: displayName,
                        category,
                        url: validLocalUrl,
                        handle: extractHandle(category, validLocalUrl, localMatch.handle),
                        isConfigured: true,
                        source: 'site_config',
                    };
                }
            }
        }

        // Step 3: If neither source has a valid link, omit it gracefully (hide)
        if (chosenLink) {
            resolved.push(chosenLink);
        }
    }

    return resolved;
}
