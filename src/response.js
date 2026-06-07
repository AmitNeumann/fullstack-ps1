/**
 * response.js — Phase 3: Chainable HTTP response builder
 *
 * Instead of manually concatenating status lines and headers in every route,
 * we expose a fluent API similar to Express:
 *
 *   res.status(200).json({ ok: true });
 *   res.status(404).send('Not Found');
 *
 * Each method returns `res` so calls can be chained.
 * When `.send()` or `.json()` runs, we convert everything into a raw HTTP
 * string and write it to the TCP socket with socket.end().
 */

/** Maps numeric status codes to their HTTP reason phrase. */
const STATUS_MESSAGES = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  400: 'Bad Request',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  500: 'Internal Server Error',
};

/**
 * Converts status code, headers, and body into a valid HTTP/1.1 response
 * string ready to send over a TCP socket.
 *
 * HTTP/1.1 format reminder:
 *   HTTP/1.1 200 OK\r\n          ← status line
 *   Content-Type: ...\r\n        ← headers (each ends with \r\n)
 *   Content-Length: ...\r\n
 *   Connection: close\r\n
 *   \r\n                         ← blank line separates headers from body
 *   {"message":"Hello"}          ← body
 *
 * @param {number} statusCode
 * @param {Record<string, string>} headers
 * @param {string | Buffer} body
 * @returns {Buffer}
 */
function buildHttpResponse(statusCode, headers, body) {
  const reason = STATUS_MESSAGES[statusCode] ?? 'Unknown';
  const statusLine = `HTTP/1.1 ${statusCode} ${reason}`;
  const bodyBuffer = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');

  // Always include Content-Length and Connection: close for our framework.
  const responseHeaders = {
    ...headers,
    'Content-Length': String(bodyBuffer.length),
    Connection: 'close',
  };

  const headerLines = Object.entries(responseHeaders)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\r\n');

  const headerSection = `${statusLine}\r\n${headerLines}\r\n\r\n`;
  return Buffer.concat([Buffer.from(headerSection, 'utf8'), bodyBuffer]);
}

/**
 * Creates a chainable response object bound to a single TCP socket.
 *
 * @param {import('node:net').Socket} socket
 */
export function createResponse(socket) {
  let statusCode = 200;
  /** @type {Record<string, string>} */
  const headers = {};
  let sent = false;

  const res = {
    /**
     * Set the HTTP status code. Chainable — returns `res`.
     * Does NOT send anything yet; call .json() or .send() to finish.
     *
     * @param {number} code
     */
    status(code) {
      statusCode = code;
      return res;
    },

    /**
     * Set a response header. Chainable — returns `res`.
     *
     * @param {string} key
     * @param {string} value
     */
    set(key, value) {
      headers[key.toLowerCase()] = value;
      return res;
    },

    /**
     * Send a JSON response. Automatically sets Content-Type and stringifies
     * the data object, then delegates to .send().
     *
     * @param {unknown} data
     */
    json(data) {
      const body = JSON.stringify(data);
      return res.set('Content-Type', 'application/json; charset=utf-8').send(body);
    },

    /**
     * Send a plain-text (or pre-serialized) response body over the socket.
     * This is the terminal method — it calls socket.end() exactly once.
     *
     * @param {string | Buffer} text
     */
    send(text) {
      if (sent) return res; // guard against double-send crashes
      sent = true;

      const body = Buffer.isBuffer(text) ? text : String(text);

      // Default Content-Type if the caller didn't set one via .set()
      if (!headers['content-type']) {
        headers['Content-Type'] = 'text/plain; charset=utf-8';
      }

      const raw = buildHttpResponse(statusCode, headers, body);
      socket.end(raw);
      return res;
    },

    /** @returns {boolean} Whether a response has already been sent. */
    get isSent() {
      return sent;
    },
  };

  return res;
}
