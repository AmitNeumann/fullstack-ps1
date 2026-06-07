/**
 * parseRequest.js — Phase 2: Turn raw TCP bytes into a structured request object
 *
 * When a client sends an HTTP request, it arrives as a single string of bytes
 * (or a Buffer). An HTTP/1.1 request looks like this on the wire:
 *
 *   GET /api/users?id=42 HTTP/1.1\r\n
 *   Host: localhost:3000\r\n
 *   Accept: application/json\r\n
 *   \r\n
 *   (optional body)
 *
 * Our job is to split that text into meaningful pieces using plain string
 * operations — no `http` module, no Express.
 */

/**
 * Parses a raw HTTP/1.1 request string (or Buffer) into a JavaScript object.
 *
 * @param {string | Buffer} rawData  Bytes received from socket.on('data')
 * @returns {{
 *   method: string,
 *   path: string,
 *   fullPath: string,
 *   version: string,
 *   query: Record<string, string>,
 *   headers: Record<string, string>,
 *   body: string | object
 * }}
 */
export function parseRequest(rawData) {
  // socket.on('data') gives us a Buffer; .toString() converts it to UTF-8 text.
  const raw = Buffer.isBuffer(rawData) ? rawData.toString('utf8') : String(rawData);

  if (!raw.trim()) {
    throw new Error('Empty HTTP request');
  }

  /**
   * Step 1 — Split headers from body.
   *
   * HTTP uses a blank line (\r\n\r\n) to mark "headers are done, body starts".
   * split('\r\n\r\n') returns an array:
   *   [0] = everything before the blank line (request line + headers)
   *   [1] = everything after (the body, if any)
   *
   * We destructure with a default so GET requests (no body) get body = ''.
   */
  const [headerSection, body = ''] = raw.split('\r\n\r\n');

  /**
   * Step 2 — Split the header section into individual lines.
   *
   * Each header line ends with \r\n, so split('\r\n') gives us an array:
   *   lines[0] = request line  →  "GET /path?foo=bar HTTP/1.1"
   *   lines[1] = first header  →  "Host: localhost:3000"
   *   lines[2] = second header →  "Accept: text/html"
   *   ...
   */
  const lines = headerSection.split('\r\n');

  /**
   * Step 3 — Parse the request line (always the first line).
   *
   * Format:  METHOD SP Request-URI SP HTTP-Version
   * Example: "GET /api/users?id=1 HTTP/1.1"
   *
   * split(' ') breaks on spaces → [method, fullPath, version]
   * fullPath includes the path AND any ?query=string attached to it.
   */
  const requestLine = lines[0]?.trim();
  if (!requestLine) {
    throw new Error('Missing HTTP request line');
  }

  const requestParts = requestLine.split(' ');
  const method = requestParts[0] ?? '';
  const fullPath = requestParts[1] ?? '/';
  const version = requestParts[2] ?? 'HTTP/1.1';

  /**
   * Step 4 — Separate the URL path from the query string.
   *
   * fullPath might be "/search?q=hello&page=2"
   * split('?') gives:
   *   path        = "/search"
   *   queryString = "q=hello&page=2"  (defaults to '' if no ?)
   */
  const [path, queryString = ''] = fullPath.split('?');

  /**
   * Step 5 — Parse query string into a plain object.
   *
   * "q=hello&page=2" → split('&') → ["q=hello", "page=2"]
   * Each pair → split('=') → [key, value]
   * decodeURIComponent handles %20 (spaces), %2F, etc.
   */
  const query = {};
  if (queryString) {
    for (const pair of queryString.split('&')) {
      if (!pair) continue;

      const equalsIndex = pair.indexOf('=');
      const rawKey = equalsIndex === -1 ? pair : pair.slice(0, equalsIndex);
      const rawValue = equalsIndex === -1 ? '' : pair.slice(equalsIndex + 1);

      try {
        query[decodeURIComponent(rawKey)] = decodeURIComponent(rawValue);
      } catch {
        // Malformed percent-encoding — keep raw values instead of crashing.
        query[rawKey] = rawValue;
      }
    }
  }

  /**
   * Step 6 — Parse header lines into a key/value object.
   *
   * We start at index 1 because index 0 is the request line (not a header).
   * Each header looks like "Content-Type: application/json"
   *   - indexOf(':') finds the separator between name and value
   *   - .toLowerCase() on the key so "Host" and "host" are treated the same
   *   - .trim() removes accidental whitespace around the value
   */
  const headers = {};
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue; // skip empty lines (shouldn't happen, but safe)

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue; // malformed line — skip it

    const key = line.slice(0, colonIndex).trim().toLowerCase();
    const value = line.slice(colonIndex + 1).trim();
    headers[key] = value;
  }

  /**
   * Step 7 — Parse JSON body when Content-Type says so.
   *
   * For POST requests the body sits after the \r\n\r\n blank line.
   * If the client sent JSON, we parse it into a JavaScript object so
   * route handlers can use req.body.name instead of raw text.
   */
  let parsedBody = body;
  if (headers['content-type']?.includes('application/json') && body) {
    try {
      parsedBody = JSON.parse(body);
    } catch {
      // If JSON is malformed, keep the raw string — we'll handle errors later.
      parsedBody = body;
    }
  }

  return {
    method,
    path,
    fullPath,
    version,
    query,
    headers,
    body: parsedBody,
  };
}

/**
 * Returns true when `buffer` contains a complete HTTP request.
 * Browsers often send headers in one TCP chunk, but we must wait for \r\n\r\n
 * before parsing. POST requests also wait until Content-Length bytes arrive.
 *
 * @param {Buffer} buffer
 */
export function isRequestComplete(buffer) {
  const raw = buffer.toString('utf8');
  const headerEndIndex = raw.indexOf('\r\n\r\n');
  if (headerEndIndex === -1) {
    return false; // still waiting for the blank line after headers
  }

  const headerSection = raw.slice(0, headerEndIndex);
  const contentLengthMatch = headerSection.match(/^content-length:\s*(\d+)\s*$/im);
  if (!contentLengthMatch) {
    return true; // GET / HEAD — no body expected
  }

  const contentLength = Number.parseInt(contentLengthMatch[1], 10);
  const bodyStartIndex = headerEndIndex + 4; // length of '\r\n\r\n'
  const receivedBodyLength = buffer.length - bodyStartIndex;

  return receivedBodyLength >= contentLength;
}
