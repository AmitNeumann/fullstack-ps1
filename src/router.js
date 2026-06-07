/**
 * router.js — Phase 4: HTTP method + path routing with URL parameters
 *
 * Routes are registered as patterns like `/api/users/:id`.
 * At registration time we convert each pattern into a RegExp and remember
 * the parameter names. At request time, `match(method, path)` walks the
 * route list and returns the first handler whose regex matches.
 */

/**
 * Converts a path pattern with `:param` segments into a RegExp + param names.
 *
 * Example: `/api/users/:id`
 *   → regex:     /^\/api\/users\/([^/]+)$/
 *   → paramNames: ['id']
 *
 * How it works:
 *   1. Find every `:word` token and replace it with `([^/]+)` — a capture
 *      group that matches one path segment (anything except `/`).
 *   2. Escape literal forward slashes as `\/` for the RegExp source string.
 *   3. Anchor with ^ and $ so `/api/users/5` matches but `/api/users/5/extra` does not.
 *
 * @param {string} pathPattern  e.g. "/api/users/:id"
 * @returns {{ regex: RegExp, paramNames: string[] }}
 */
function pathToRegex(pathPattern) {
  const paramNames = [];

  const regexSource = pathPattern
    .replace(/:([^/]+)/g, (_match, paramName) => {
      // Remember "id" so we can build req.params.id later from capture group 1.
      paramNames.push(paramName);
      return '([^/]+)';
    })
    .replace(/\//g, '\\/'); // escape slashes for RegExp literal

  const regex = new RegExp(`^${regexSource}$`);

  return { regex, paramNames };
}

/**
 * Creates a router that stores routes and matches incoming requests.
 */
export function createRouter() {
  /** @type {{ method: string, pathPattern: string, regex: RegExp, paramNames: string[], handler: Function }[]} */
  const routes = [];

  /**
   * Register a route for a given HTTP method and path pattern.
   *
   * @param {'GET'|'POST'} method
   * @param {string} pathPattern
   * @param {Function} handler
   */
  function addRoute(method, pathPattern, handler) {
    const { regex, paramNames } = pathToRegex(pathPattern);
    routes.push({ method, pathPattern, regex, paramNames, handler });
  }

  const router = {
    /**
     * Register a GET handler.
     * @param {string} path
     * @param {Function} handler
     */
    get(path, handler) {
      addRoute('GET', path, handler);
    },

    /**
     * Register a POST handler.
     * @param {string} path
     * @param {Function} handler
     */
    post(path, handler) {
      addRoute('POST', path, handler);
    },

    /**
     * Find the first route that matches the request method and path.
     *
     * @param {string} method   e.g. "GET"
     * @param {string} path     e.g. "/api/users/42"  (no query string)
     * @returns {{ handler: Function, params: Record<string, string> } | null}
     */
    match(method, path) {
      for (const route of routes) {
        // Skip routes registered for a different HTTP method.
        if (route.method !== method) continue;

        // Try matching the actual URL path against this route's regex.
        // For `/api/users/:id` matching `/api/users/42`:
        //   match[0] = full match "/api/users/42"
        //   match[1] = first capture group "42"
        const match = path.match(route.regex);
        if (!match) continue;

        // Build req.params by pairing each capture group with its param name.
        const params = {};
        route.paramNames.forEach((name, index) => {
          params[name] = match[index + 1];
        });

        return { handler: route.handler, params };
      }

      return null; // no route matched → caller should send 404
    },
  };

  return router;
}
