import test from 'node:test';
import assert from 'node:assert/strict';
import {
    validateEmail,
    buildMailtoUrl,
    resolveContactEmail,
    validatePlatformUrl,
    getPlatformCategory,
    resolveSocialLinks,
    PLATFORM_CATEGORIES,
} from '../src/utils/socialLinks.js';

test('Email validation and mailto URL generation', async (t) => {
    await t.test('accepts valid email addresses and trims whitespace', () => {
        assert.equal(validateEmail('  varad0404@gmail.com  '), 'varad0404@gmail.com');
        assert.equal(validateEmail('user.name+tag@sub.domain.co.uk'), 'user.name+tag@sub.domain.co.uk');
    });

    await t.test('rejects invalid, malformed, or injection emails', () => {
        assert.equal(validateEmail(''), null);
        assert.equal(validateEmail(null), null);
        assert.equal(validateEmail(undefined), null);
        assert.equal(validateEmail('not-an-email'), null);
        assert.equal(validateEmail('user@'), null);
        assert.equal(validateEmail('@domain.com'), null);
        assert.equal(validateEmail('<script>alert("xss")</script>@domain.com'), null);
        assert.equal(validateEmail('user@domain.com\r\nBcc: evil@domain.com'), null);
    });

    await t.test('generates mailto link correctly', () => {
        assert.equal(buildMailtoUrl('varad0404@gmail.com'), 'mailto:varad0404@gmail.com');
        assert.equal(buildMailtoUrl('invalid-email'), null);
    });
});

test('resolveContactEmail fallback priority', async (t) => {
    const siteConfigLinks = [
        { name: 'Email', address: 'fallback@devhut.local', url: null, isConfigured: true },
    ];

    await t.test('prioritizes valid approved profile email over siteConfig', () => {
        const resolved = resolveContactEmail('approved@devhut.local', siteConfigLinks);
        assert.equal(resolved?.email, 'approved@devhut.local');
        assert.equal(resolved?.mailtoUrl, 'mailto:approved@devhut.local');
    });

    await t.test('falls back to siteConfig when profile email is missing or empty', () => {
        const resolved = resolveContactEmail('', siteConfigLinks);
        assert.equal(resolved?.email, 'fallback@devhut.local');
        assert.equal(resolved?.mailtoUrl, 'mailto:fallback@devhut.local');
    });

    await t.test('falls back to siteConfig when profile email is malformed', () => {
        const resolved = resolveContactEmail('not_a_valid_email', siteConfigLinks);
        assert.equal(resolved?.email, 'fallback@devhut.local');
        assert.equal(resolved?.mailtoUrl, 'mailto:fallback@devhut.local');
    });

    await t.test('returns null (hides email) when both profile and siteConfig emails are missing/invalid', () => {
        const resolved = resolveContactEmail(null, [
            { name: 'Email', address: null, url: null, isConfigured: false },
        ]);
        assert.equal(resolved, null);
    });
});

test('Platform URL validation and security', async (t) => {
    await t.test('strictly accepts valid platform URLs', () => {
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.GITHUB, 'https://github.com/varad0404'),
            'https://github.com/varad0404'
        );
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.LINKEDIN, 'https://www.linkedin.com/in/varad-pandey'),
            'https://www.linkedin.com/in/varad-pandey'
        );
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.PORTFOLIO, 'https://varadpandey.dev'),
            'https://varadpandey.dev/'
        );
    });

    await t.test('rejects malicious schemes and invalid protocols', () => {
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.GITHUB, 'javascript:alert(1)'),
            null
        );
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.GITHUB, 'data:text/html,<script>alert(1)</script>'),
            null
        );
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.PORTFOLIO, 'file:///etc/passwd'),
            null
        );
    });

    await t.test('rejects mismatched platform domains', () => {
        // Evil phishing domain masquerading as GitHub
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.GITHUB, 'https://evil-phishing-github.com/user'),
            null
        );
        // Portfolio must not spoof github or linkedin
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.PORTFOLIO, 'https://github.com/user'),
            null
        );
    });

    await t.test('rejects URLs with credentials', () => {
        assert.equal(
            validatePlatformUrl(PLATFORM_CATEGORIES.GITHUB, 'https://admin:secret@github.com/varad'),
            null
        );
    });
});

test('resolveSocialLinks: deduplication, deterministic selection, and fallback', async (t) => {
    const siteConfigLinks = [
        { name: 'GitHub', url: 'https://github.com/siteconfig-user', handle: '@siteconfig-user', isConfigured: true },
        { name: 'LinkedIn', url: null, handle: '/in/developer', isConfigured: false },
        { name: 'Twitter / X', url: null, handle: '@developer', isConfigured: false },
    ];

    await t.test('selects approved profile links and deduplicates multiple entries deterministically', () => {
        const profileLinks = [
            // Generic root domain first
            { platform: 'GitHub', url: 'https://github.com' },
            // Specific profile link second (should be preferred by rule: specific profile path over bare domain)
            { platform: 'GitHub', url: 'https://github.com/varad0404' },
            // Malformed duplicate third
            { platform: 'GitHub', url: 'javascript:alert(1)' },
            // Valid LinkedIn
            { platform: 'LinkedIn', url: 'https://www.linkedin.com/in/varadpandey' },
            // Valid Portfolio
            { platform: 'Personal Website', url: 'https://varadpandey.dev' },
        ];

        const resolved = resolveSocialLinks(profileLinks, siteConfigLinks);

        // Expect: GitHub, LinkedIn, Portfolio (Twitter is unconfigured in both, so hidden)
        assert.equal(resolved.length, 3);

        const github = resolved.find(r => r.category === PLATFORM_CATEGORIES.GITHUB);
        assert.equal(github?.url, 'https://github.com/varad0404');
        assert.equal(github?.handle, '@varad0404');
        assert.equal(github?.source, 'approved_profile');

        const linkedin = resolved.find(r => r.category === PLATFORM_CATEGORIES.LINKEDIN);
        assert.equal(linkedin?.url, 'https://www.linkedin.com/in/varadpandey');
        assert.equal(linkedin?.handle, '/in/varadpandey');

        const portfolio = resolved.find(r => r.category === PLATFORM_CATEGORIES.PORTFOLIO);
        assert.equal(portfolio?.url, 'https://varadpandey.dev/');
    });

    await t.test('falls back to siteConfig when link is missing from approved profile', () => {
        const profileLinks = [
            // Profile only has LinkedIn
            { platform: 'LinkedIn', url: 'https://linkedin.com/in/varadpandey' },
        ];

        const resolved = resolveSocialLinks(profileLinks, siteConfigLinks);

        // GitHub should come from siteConfig, LinkedIn from approved profile
        const github = resolved.find(r => r.category === PLATFORM_CATEGORIES.GITHUB);
        assert.equal(github?.url, 'https://github.com/siteconfig-user');
        assert.equal(github?.source, 'site_config');

        const linkedin = resolved.find(r => r.category === PLATFORM_CATEGORIES.LINKEDIN);
        assert.equal(linkedin?.url, 'https://linkedin.com/in/varadpandey');
        assert.equal(linkedin?.source, 'approved_profile');
    });

    await t.test('gracefully hides links that are missing from both profile and siteConfig', () => {
        const resolved = resolveSocialLinks([], [
            { name: 'GitHub', url: null, isConfigured: false },
            { name: 'LinkedIn', url: null, isConfigured: false },
            { name: 'Twitter / X', url: null, isConfigured: false },
        ]);

        // None are configured or approved -> array is empty, all hidden gracefully
        assert.equal(resolved.length, 0);
    });
});
