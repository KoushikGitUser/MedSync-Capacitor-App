const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Creates a minimal HTTP client for sync API calls.
 * @param {string} baseUrl - Base URL of the server (e.g. "https://api.example.com")
 */
export function createHttpClient(baseUrl) {
  let authToken = null;

  function buildHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    return headers;
  }

  async function request(method, path, body) {
    const url = `${baseUrl.replace(/\/$/, '')}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        method,
        headers: buildHeaders(),
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }

      if (!res.ok) {
        const err = new Error(parsed?.message || `HTTP ${res.status}`);
        err.status = res.status;
        err.body = parsed;
        throw err;
      }
      return parsed;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error('Request timed out');
        timeoutErr.status = 0;
        throw timeoutErr;
      }
      throw err;
    }
  }

  return {
    setAuthToken(token) {
      authToken = token;
    },
    post(path, body) {
      return request('POST', path, body);
    },
    get(path) {
      return request('GET', path);
    },
  };
}
