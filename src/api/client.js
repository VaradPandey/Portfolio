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

    if (!headers['Content-Type']) {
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
