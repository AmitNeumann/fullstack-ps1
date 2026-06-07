/**
 * app.js — Core application wrapper + Middleware Chain (Creative Feature)
 *
 * This module ties together everything built so far:
 *   TCP server  →  parseRequest  →  middleware chain  →  router  →  response
 *
 * The middleware chain works like Express:
 *   app.use((req, res, next) => { ...; next(); });
 *
 * Each middleware receives a `next` callback. Calling `next()` hands control
 * to the next middleware in the array. When every middleware has called
 * `next()`, we fall through to the router and run the matching route handler.
 */

import { createServer } from './server.js';
import { parseRequest, isRequestComplete } from './parseRequest.js';
import { createResponse } from './response.js';
import { createRouter } from './router.js';
import { serveStatic } from './static.js';

/**
 * Creates a mini-framework application instance.
 */
export function createApp() {
  /** @type {Function[]} Middleware functions registered via app.use() */
  const middlewares = [];

  const router = createRouter();

  const app = {
    /**
     * Register global middleware. Middleware runs BEFORE route matching,
     * in the order it was registered.
     *
     * @param {(req: object, res: object, next: () => void) => void} handler
     */
    use(handler) {
      middlewares.push(handler);
    },

    /**
     * Serve static files from a directory (e.g. './public').
     * Registered as middleware so it runs before API route matching.
     * If no matching file exists, next() falls through to the router.
     *
     * @param {string} dir
     */
    static(dir) {
      middlewares.push(serveStatic(dir));
    },

    /** Delegate GET route registration to the router. */
    get(path, handler) {
      router.get(path, handler);
    },

    /** Delegate POST route registration to the router. */
    post(path, handler) {
      router.post(path, handler);
    },

    /**
     * Start the TCP server on the given port.
     *
     * @param {number} port
     * @param {() => void} [callback]
     */
    listen(port, callback) {
      const server = createServer((socket) => {
        handleConnection(socket);
      });

      server.listen(port, () => {
        console.log(`[App] Server listening on http://localhost:${port}`);
        if (callback) callback();
      });

      return server;
    },
  };

  /**
   * Handle one TCP connection: buffer bytes, parse, run middleware + router.
   *
   * @param {import('node:net').Socket} socket
   */
  function handleConnection(socket) {
    let buffer = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);

      if (!isRequestComplete(buffer)) {
        return; // wait for more bytes (headers or POST body)
      }

      let req;
      let res;

      try {
        const parsed = parseRequest(buffer);

        // Enrich the parsed request with params (filled in by the router later).
        req = { ...parsed, params: {} };
        res = createResponse(socket);
      } catch (error) {
        console.error('[App] Failed to parse request:', error.message);
        const errorRes = createResponse(socket);
        errorRes.status(400).send('Bad Request');
        return;
      }

      /**
       * ── Middleware Chain (the `next()` loop) ──────────────────────────
       *
       * We keep an `index` pointer into the middlewares array.
       * `runMiddleware(i)` runs middleware[i] and passes it a `next` function.
       *
       * When middleware calls next():
       *   → runMiddleware(i + 1)  — advance to the next middleware
       *
       * When i reaches middlewares.length:
       *   → all middleware finished — fall through to the router
       *
       * Visual flow for 2 middlewares (logging, auth) + 1 route:
       *
       *   runMiddleware(0)  → logging MW runs → next()
       *   runMiddleware(1)  → auth MW runs    → next()
       *   runMiddleware(2)  → i >= length     → router.match() → handler
       *
       * If a middleware never calls next(), the chain stops there (just like
       * Express). The route handler will NOT run unless next() is invoked.
       */
      function runMiddleware(index) {
        // ── End of middleware chain: match and execute route ──
        if (index >= middlewares.length) {
          runRouteHandler(req, res);
          return;
        }

        const middleware = middlewares[index];

        try {
          middleware(req, res, () => {
            // `next()` — only continue if no response was sent yet.
            if (!res.isSent) {
              runMiddleware(index + 1);
            }
          });
        } catch (error) {
          console.error('[App] Middleware error:', error.message);
          if (!res.isSent) {
            res.status(500).json({ error: 'Internal Server Error' });
          }
        }
      }

      runMiddleware(0);
    });

    socket.on('error', (error) => {
      console.error('[App] Socket error:', error.message);
    });
  }

  /**
   * After middleware completes, find a matching route and invoke its handler.
   *
   * @param {object} req
   * @param {ReturnType<createResponse>} res
   */
  function runRouteHandler(req, res) {
    if (res.isSent) return;

    const match = router.match(req.method, req.path);

    if (!match) {
      res.status(404).json({ error: 'Not Found' });
      return;
    }

    // Attach extracted URL parameters (e.g. { id: "42" }) to the request.
    req.params = match.params;

    try {
      match.handler(req, res);
    } catch (error) {
      console.error('[App] Route handler error:', error.message);
      if (!res.isSent) {
        res.status(500).json({ error: 'Internal Server Error' });
      }
    }

    // If the handler forgot to send a response, send 404 as a safety net.
    if (!res.isSent) {
      res.status(404).json({ error: 'Not Found' });
    }
  }

  return app;
}
