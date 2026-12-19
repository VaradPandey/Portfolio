/**
 * DevHut Email Microservice API Client
 *
 * Communicates with the decoupled Express + Resend + MongoDB Atlas microservice (/api/v1).
 * Sends credentials (HTTP-only JWT cookies) and supports configurable VITE_API_URL.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

async function request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const headers = { ...options.headers };

    if (options.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }

    const config = {
        ...options,
        headers,
        credentials: 'include', // Send & receive HTTP-only JWT cookies
    };

    try {
        const response = await fetch(url, config);
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const error = new Error(data.message || `Request failed with status ${response.status}`);
            error.status = response.status;
            error.errors = data.errors || [];
            throw error;
        }

        return data;
    } catch (err) {
        if (!err.status) {
            err.isNetworkError = true;
        }
        throw err;
    }
}

export async function pingEmailService({ signal, timeoutMs = 65000 } = {}) {
    const controller = new AbortController();
    let timedOut = false;

    const onParentAbort = () => controller.abort();
    if (signal) {
        if (signal.aborted) {
            controller.abort();
        } else {
            signal.addEventListener('abort', onParentAbort, { once: true });
        }
    }

    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeoutMs);

    try {
        const response = await fetch(`${API_BASE}/ping`, {
            method: 'GET',
            cache: 'no-store',
            signal: controller.signal,
        });
        if (!response.ok) return false;
        const data = await response.json().catch(() => null);
        return Boolean(data && data.success === true && data.status === 'ok');
    } catch {
        return timedOut ? false : false;
    } finally {
        clearTimeout(timer);
        if (signal) {
            signal.removeEventListener('abort', onParentAbort);
        }
    }
}

export async function initContactSession() {
    return request('/contact/session');
}

export async function sendContactMessage(payload) {
    return request('/contact', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function fetchContactStatus(id) {
    return request(`/contact/${id}/status`);
}
