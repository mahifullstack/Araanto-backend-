const { z } = require('zod');

function extractRouterPrefix(layer) {
  if (!layer.regexp || layer.regexp.fast_slash) return '';
  let str = layer.regexp
    .toString()
    .replace('\\/?(?=\\/|$)', '')
    .replace('/^', '')
    .replace('/i', '')
    .replace(/\\\//g, '/')
    .replace(/\(\?:\(\[\^\/]\+\?\)\)/g, '{id}')
    .replace(/\(\?:\(\[\^\/]\+\)\)/g, '{id}');
  str = str.replace(/\?$/, '').replace(/\/$/, '');
  if (layer.keys && layer.keys.length > 0) {
    let idx = 0;
    str = str.replace(/\{id\}/g, () => {
      const key = layer.keys[idx++];
      return key && key.name ? `{${key.name}}` : '{id}';
    });
  }
  return str;
}

function normalizePath(prefix, routePath) {
  const joined = `${prefix}${routePath === '/' ? '' : routePath}`
    .replace(/\/+/g, '/')
    .replace(/\/$/, '')
    .replace(/:([A-Za-z0-9_]+)/g, '{$1}');
  return joined || '/';
}

function cleanJsonSchemaForOpenApi(node) {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map(cleanJsonSchemaForOpenApi);

  const out = {};
  for (const [key, val] of Object.entries(node)) {
    if (key === '$schema' || key === '$defs' || key === 'definitions') continue;
    if (key === 'propertyNames') continue;
    if (key === 'anyOf' && Array.isArray(val)) {
      const cleaned = val.map(cleanJsonSchemaForOpenApi);
      const nonNull = cleaned.filter((v) => v && v.type !== 'null');
      const hasNull = cleaned.some((v) => v && v.type === 'null');
      if (nonNull.length === 1 && hasNull) {
        Object.assign(out, nonNull[0], { nullable: true });
        continue;
      }
      out.anyOf = cleaned;
      continue;
    }
    if (key === 'type' && Array.isArray(val)) {
      const nonNull = val.filter((t) => t !== 'null');
      if (nonNull.length === 1 && val.includes('null')) {
        out.type = nonNull[0];
        out.nullable = true;
        continue;
      }
    }
    out[key] = cleanJsonSchemaForOpenApi(val);
  }
  return out;
}

function toOpenApiSchema(zodSchema) {
  if (!zodSchema || typeof z.toJSONSchema !== 'function') return null;
  try {
    const raw = z.toJSONSchema(zodSchema, {
      io: 'input',
      unrepresentable: 'any',
    });
    return cleanJsonSchemaForOpenApi(raw);
  } catch (_err) {
    return null;
  }
}

function walkRouter(router, prefix, routesOut) {
  if (!router || !Array.isArray(router.stack)) return;
  for (const layer of router.stack) {
    if (layer.route) {
      const routePaths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const methods = Object.keys(layer.route.methods || {}).filter((m) => layer.route.methods[m]);
      const validators = (layer.route.stack || [])
        .map((s) => s.handle)
        .filter((h) => h && h._zodSchema && h._source);

      for (const rp of routePaths) {
        const fullPath = normalizePath(prefix, rp);
        for (const method of methods) {
          routesOut.push({ method: method.toLowerCase(), path: fullPath, validators });
        }
      }
    } else if (layer.name === 'router' && layer.handle && Array.isArray(layer.handle.stack)) {
      const subPrefix = normalizePath(prefix, extractRouterPrefix(layer));
      walkRouter(layer.handle, subPrefix, routesOut);
    }
  }
}

function enrichSwagger(spec, v1Router, basePath = '/api/v1') {
  if (!spec || !spec.paths || !v1Router) return spec;
  const collected = [];
  walkRouter(v1Router, basePath, collected);

  let enrichedBodyCount = 0;
  let enrichedQueryCount = 0;

  for (const entry of collected) {
    const pathObj = spec.paths[entry.path];
    if (!pathObj) continue;
    const op = pathObj[entry.method];
    if (!op) continue;

    for (const v of entry.validators) {
      if (v._source === 'body' && ['post', 'put', 'patch'].includes(entry.method) && !op.requestBody) {
        const schema = toOpenApiSchema(v._zodSchema);
        if (schema && schema.type === 'object' && schema.properties && Object.keys(schema.properties).length > 0) {
          op.requestBody = {
            required: Array.isArray(schema.required) && schema.required.length > 0,
            content: {
              'application/json': {
                schema,
              },
            },
          };
          enrichedBodyCount += 1;
        }
      } else if (v._source === 'query' && entry.method === 'get') {
        const schema = toOpenApiSchema(v._zodSchema);
        if (schema && schema.properties) {
          op.parameters = Array.isArray(op.parameters) ? op.parameters : [];
          const existingNames = new Set(op.parameters.map((p) => `${p.in}:${p.name}`));
          const reqSet = new Set(schema.required || []);
          for (const [paramName, paramSchema] of Object.entries(schema.properties)) {
            if (existingNames.has(`query:${paramName}`)) continue;
            op.parameters.push({
              in: 'query',
              name: paramName,
              required: reqSet.has(paramName),
              schema: paramSchema,
            });
            enrichedQueryCount += 1;
          }
        }
      }
    }
  }

  return spec;
}

module.exports = { enrichSwagger };
