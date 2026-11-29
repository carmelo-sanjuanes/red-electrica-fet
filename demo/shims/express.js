// Enrutador mínimo compatible con Express 4 (Router, get/post/patch/delete/use, :params, next(err)).
// Solo para el modo demostración: ejecuta las mismas rutas de server/routes en el navegador.

function compile(pattern, prefix) {
  const keys = [];
  const clean = pattern === '/' ? '' : pattern.replace(/\/$/, '');
  const source = clean.replace(/\/:([A-Za-z_]\w*)/g, (_m, key) => {
    keys.push(key);
    return '/([^/]+)';
  });
  return { keys, regex: new RegExp(`^${source}${prefix ? '(?=/|$)' : '/?$'}`) };
}

export class RouterShim {
  constructor() {
    this.layers = [];
  }

  #add(method, path, handlers) {
    if (typeof path === 'function') {
      handlers = [path, ...handlers];
      path = '/';
    }
    const { keys, regex } = compile(path, method === 'USE');
    this.layers.push({ method, keys, regex, handlers: handlers.flat() });
    return this;
  }

  use(path, ...handlers) {
    return this.#add('USE', path, handlers);
  }
  get(path, ...handlers) {
    return this.#add('GET', path, handlers);
  }
  post(path, ...handlers) {
    return this.#add('POST', path, handlers);
  }
  patch(path, ...handlers) {
    return this.#add('PATCH', path, handlers);
  }
  put(path, ...handlers) {
    return this.#add('PUT', path, handlers);
  }
  delete(path, ...handlers) {
    return this.#add('DELETE', path, handlers);
  }

  /** Recorre las capas como Express: next() continúa, next(err) salta al manejador de errores. */
  handle(req, res, done, subpath = req.path) {
    let index = 0;
    const next = (err) => {
      if (err) return done(err);
      while (index < this.layers.length) {
        const layer = this.layers[index++];
        if (layer.method !== 'USE' && layer.method !== req.method) continue;
        const match = layer.regex.exec(subpath);
        if (!match) continue;
        const params = { ...req.params };
        layer.keys.forEach((k, i) => (params[k] = decodeURIComponent(match[i + 1])));
        req.params = params;
        let h = 0;
        const step = (e) => {
          if (e) return done(e);
          const handler = layer.handlers[h++];
          if (!handler) return next();
          if (handler instanceof RouterShim)
            return handler.handle(req, res, (e2) => (e2 ? done(e2) : step()), subpath.slice(match[0].length) || '/');
          try {
            const out = handler(req, res, step);
            if (out && typeof out.catch === 'function') out.catch(done);
          } catch (e3) {
            done(e3);
          }
        };
        return step();
      }
      done();
    };
    next();
  }
}

export function Router() {
  return new RouterShim();
}

export default { Router };
