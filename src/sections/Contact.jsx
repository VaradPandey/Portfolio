import React, { useState, useRef, useMemo, useEffect } from 'react';
import { siteConfig } from '../data/siteConfig';
import { pingEmailService, sendContactMessage, fetchContactStatus } from '../api/client';
import { resolveContactEmail, resolveSocialLinks } from '../utils/socialLinks';
import { gsap, useGSAP } from '../utils/gsap';
import { withGlitch } from '../utils/pixelGlitch';
import '../styles/contact.css';

/**
 * Contact Section
 *
 * "Spawn Point" contact & collaboration section:
 * - Visitor enters their own email + message content and submits to the async BullMQ/Resend microservice
 * - Stores submission & outbox records in MongoDB Atlas (portfolio.emails / email_outbox)
 * - Uses HTTP-only JWT cookie session to track bounded delivery status (queued -> processing -> sent -> delivered)
 * - Displays configured social links from src/data/siteConfig.js
 */
const TERMINAL_DELIVERY_STATUSES = new Set(['delivered', 'failed', 'bounced', 'complained']);
const FAILURE_DELIVERY_STATUSES = new Set(['failed', 'bounced', 'complained']);
const STATUS_POLL_DELAYS_MS = [3500, 6000, 10000];

function getDeliveryStatusCopy(deliveryState, fallbackMessage = 'Your message has been queued for delivery.') {
    switch (deliveryState) {
        case 'queued':
            return 'Your message has been queued for delivery.';
        case 'processing':
            return 'Your message is being dispatched via Resend...';
        case 'sent':
        case 'delivery_delayed':
            return 'Message sent via Resend. Awaiting final delivery confirmation...';
        case 'delivered':
            return 'Message delivered via Resend! Thank you for reaching out.';
        case 'failed':
        case 'bounced':
        case 'complained':
            return 'Email delivery failed after background retries. Please reach out to varad0404@gmail.com directly.';
        default:
            return fallbackMessage;
    }
}

export default function Contact() {
    const [copied, setCopied] = useState(false);
    const [serviceReady, setServiceReady] = useState(false);
    const [takingLong, setTakingLong] = useState(false);
    const [formData, setFormData] = useState({
        senderEmail: '',
        content: '',
        hp_field: '',
    });
    const [status, setStatus] = useState({
        loading: false,
        success: false,
        error: null,
        message: '',
        deliveryState: null,
    });
    const contactRef = useRef(null);
    const statusTimerRef = useRef(null);
    const pollRunIdRef = useRef(0);

    useEffect(() => {
        const controller = new AbortController();
        let retryTimer = null;
        let disposed = false;

        const slowHintTimer = setTimeout(() => {
            if (!disposed) setTakingLong(true);
        }, 6000);

        const wakeUpService = async () => {
            while (!disposed && !controller.signal.aborted) {
                const ok = await pingEmailService({ signal: controller.signal, timeoutMs: 65000 });
                if (disposed || controller.signal.aborted) return;

                if (ok) {
                    setServiceReady(true);
                    return;
                }

                await new Promise((resolve) => {
                    retryTimer = setTimeout(resolve, 2500);
                });
            }
        };

        wakeUpService();

        return () => {
            disposed = true;
            controller.abort();
            clearTimeout(slowHintTimer);
            if (retryTimer) clearTimeout(retryTimer);
            pollRunIdRef.current += 1;
            if (statusTimerRef.current) {
                clearTimeout(statusTimerRef.current);
            }
        };
    }, []);

    const resolvedEmailData = useMemo(() => {
        return resolveContactEmail(null, siteConfig.socialLinks);
    }, []);

    const activeEmailAddress = resolvedEmailData?.email || null;
    const activeEmailUrl = resolvedEmailData?.mailtoUrl || null;
    const isEmailConfigured = Boolean(activeEmailAddress);

    const handleCopyEmail = () => {
        if (activeEmailAddress && navigator?.clipboard?.writeText) {
            navigator.clipboard.writeText(activeEmailAddress);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        }
    };

    const displaySocialLinks = useMemo(() => {
        return resolveSocialLinks([], siteConfig.socialLinks);
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.senderEmail.trim() || !formData.content.trim()) {
            setStatus({
                loading: false,
                success: false,
                error: 'Please enter both your email address and message content.',
                message: '',
                deliveryState: null,
            });
            return;
        }

        setStatus({
            loading: true,
            success: false,
            error: null,
            message: 'Queueing message...',
            deliveryState: null,
        });

        try {
            const res = await sendContactMessage(formData);
            const submissionId = res?.data?.id;
            const initialDelivery = res?.data?.status || 'queued';

            setStatus({
                loading: false,
                success: !FAILURE_DELIVERY_STATUSES.has(initialDelivery),
                error: FAILURE_DELIVERY_STATUSES.has(initialDelivery)
                    ? getDeliveryStatusCopy(initialDelivery)
                    : null,
                message: FAILURE_DELIVERY_STATUSES.has(initialDelivery)
                    ? ''
                    : getDeliveryStatusCopy(initialDelivery, res.message),
                deliveryState: initialDelivery,
            });
            setFormData({ senderEmail: '', content: '', hp_field: '' });

            // Bounded progressive polling until terminal state (delivered / failed / bounced / complained)
            if (submissionId && !TERMINAL_DELIVERY_STATUSES.has(initialDelivery)) {
                pollRunIdRef.current += 1;
                const currentRunId = pollRunIdRef.current;
                if (statusTimerRef.current) clearTimeout(statusTimerRef.current);

                const scheduleNextPoll = (attemptIdx) => {
                    if (attemptIdx >= STATUS_POLL_DELAYS_MS.length) return;

                    statusTimerRef.current = setTimeout(async () => {
                        if (pollRunIdRef.current !== currentRunId) return;

                        try {
                            const statusRes = await fetchContactStatus(submissionId);
                            if (pollRunIdRef.current !== currentRunId) return;

                            const liveStatus = statusRes?.data?.status;
                            if (liveStatus) {
                                const isFailure = FAILURE_DELIVERY_STATUSES.has(liveStatus);
                                setStatus((prev) => ({
                                    ...prev,
                                    success: !isFailure,
                                    error: isFailure ? getDeliveryStatusCopy(liveStatus) : null,
                                    deliveryState: liveStatus,
                                    message: isFailure
                                        ? ''
                                        : getDeliveryStatusCopy(liveStatus, prev.message),
                                }));

                                if (TERMINAL_DELIVERY_STATUSES.has(liveStatus)) {
                                    return;
                                }
                            }
                        } catch {
                            // Stop unnecessary polling if session/rate check fails; fallback state remains shown
                            return;
                        }

                        scheduleNextPoll(attemptIdx + 1);
                    }, STATUS_POLL_DELAYS_MS[attemptIdx]);
                };

                scheduleNextPoll(0);
            }
        } catch (err) {
            const detailError =
                Array.isArray(err.errors) && err.errors.length > 0
                    ? err.errors.map((e) => e.message).filter(Boolean).join(' • ')
                    : null;
            setStatus({
                loading: false,
                success: false,
                error: detailError || err.message || 'Transmission failed. Please try again shortly.',
                message: '',
                deliveryState: null,
            });
        }
    };

    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: '.contact-card',
                start: 'top 92%',
                once: true,
            },
            defaults: {
                ease: 'power2.out',
                duration: 0.55,
            },
        });

        tl.from('.contact-card', {
            opacity: 0,
            y: 20,
            duration: 0.6,
            clearProps: 'opacity,transform',
        })
        .from('.contact-form-container', {
            opacity: 0,
            y: 14,
            duration: 0.45,
            clearProps: 'opacity,transform',
        }, '-=0.2');

        if (contactRef.current?.querySelector('.contact-email-box')) {
            tl.from('.contact-email-box', {
                opacity: 0,
                y: 12,
                duration: 0.45,
                clearProps: 'opacity,transform',
            }, '-=0.25');
        }

        if (contactRef.current?.querySelectorAll('.social-pill').length > 0) {
            tl.from('.social-pill', {
                opacity: 0,
                y: 8,
                stagger: 0.06,
                duration: 0.35,
                clearProps: 'opacity,transform',
            }, '-=0.25');
        }
    }, { scope: contactRef, dependencies: [isEmailConfigured, displaySocialLinks.length] });

    return (
        <section id="contact" ref={contactRef} className="contact-section" aria-label="Contact and Connect">
            <div className="container-narrow">
                <div className="contact-card">
                    <div className="section-label">✦ CONTACT · SPAWN POINT</div>
                    <h2 className="contact-title">Let&apos;s build something memorable.</h2>
                    <p className="contact-lead">
                        Have an engineering inquiry, a project proposal, or want to connect regarding development craft? Enter your email and message below.
                    </p>

                    {/* Interactive Contact Form (scoped wake-up screen while Render service boots) */}
                    <div className="contact-form-container">
                        {!serviceReady ? (
                            <div className="contact-wakeup-screen">
                                <progress
                                    aria-label="Waiting for email service to wake up"
                                    className="contact-wake-spinner"
                                />
                                <p className="contact-wakeup-text">
                                    Waiting for email service to wake up
                                </p>
                                {takingLong && (
                                    <p className="contact-wakeup-hint">
                                        Starting backend service — the rest of the site is ready to explore.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <>
                                {status.success && (
                                    <div className="form-feedback form-feedback-success" role="status">
                                        <span>✦</span>
                                        <span>
                                            {status.message}
                                            {status.deliveryState ? ` (Status: ${status.deliveryState})` : ''}
                                        </span>
                                    </div>
                                )}
                                {status.error && (
                                    <div className="form-feedback form-feedback-error" role="alert">
                                        <span>⚠️</span>
                                        <span>{status.error}</span>
                                    </div>
                                )}

                                <form className="contact-form" onSubmit={handleSubmit} noValidate>
                                    {/* Honeypot field for bot protection */}
                                    <input
                                        type="text"
                                        name="hp_field"
                                        value={formData.hp_field}
                                        onChange={handleChange}
                                        className="hp-field"
                                        tabIndex="-1"
                                        autoComplete="off"
                                    />

                                    <div className="form-group">
                                        <label htmlFor="contact-email" className="form-label">
                                            Your Email Address *
                                        </label>
                                        <input
                                            id="contact-email"
                                            type="email"
                                            name="senderEmail"
                                            value={formData.senderEmail}
                                            onChange={handleChange}
                                            autoComplete="email"
                                            required
                                            placeholder="you@domain.com"
                                            className="form-input"
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="contact-content" className="form-label">
                                            Message Content *
                                        </label>
                                        <textarea
                                            id="contact-content"
                                            name="content"
                                            value={formData.content}
                                            onChange={handleChange}
                                            required
                                            placeholder="Share details regarding your project, timeline, or engineering inquiry..."
                                            className="form-textarea"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={status.loading}
                                        onClick={withGlitch()}
                                        className="form-submit-btn"
                                    >
                                        {status.loading ? '✦ Transmitting...' : 'Submit ↗'}
                                    </button>
                                </form>
                            </>
                        )}
                    </div>

                    {/* Email Reachout Box (only rendered when configured in siteConfig) */}
                    {isEmailConfigured && (
                        <div className="contact-email-box">
                            <div className="email-display">
                                <span className="email-icon" aria-hidden="true">✉</span>
                                <span className="email-address">{activeEmailAddress}</span>
                            </div>
                            <div className="email-actions">
                                <button
                                    type="button"
                                    className="copy-email-btn"
                                    onClick={withGlitch(handleCopyEmail)}
                                    aria-label="Copy email address to clipboard"
                                >
                                    {copied ? '✓ Copied!' : 'Copy Email'}
                                </button>
                                <a
                                    href={activeEmailUrl}
                                    onClick={withGlitch()}
                                    className="mail-to-btn"
                                    aria-label={`Send direct email to ${activeEmailAddress}`}
                                >
                                    Open Mail ↗
                                </a>
                            </div>
                        </div>
                    )}

                    {/* Social Channels List (configured in src/data/siteConfig.js) */}
                    {displaySocialLinks.length > 0 && (
                        <div className="contact-social-channels">
                            <span className="channels-label">Developer Profiles &amp; Social Channels:</span>
                            <div className="social-pill-group">
                                {displaySocialLinks.map((social) => (
                                    <a
                                        key={social.name}
                                        href={social.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={withGlitch()}
                                        className="social-pill active-pill"
                                        aria-label={`Visit ${social.name} profile`}
                                    >
                                        <span>{social.name}</span>
                                        <span className="pill-arrow" aria-hidden="true">↗</span>
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Status Footer Note */}
                    <div className="contact-footer-note">
                        <span className="note-dot" />
                        <span className="note-text">
                            Transmission point routed to <code>varad0404@gmail.com</code> · Replies sent directly to your email
                        </span>
                    </div>
                </div>
            </div>
        </section>
    );
}
