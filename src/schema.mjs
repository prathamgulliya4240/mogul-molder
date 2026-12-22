// A small checker for the JSON shapes the AI must return.
export const str = { type: 'string' };
export const num = { type: 'number' };
export const bool = { type: 'boolean' };
export const list = (items) => ({ type: 'array', items });
export const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

export function check(value, schema, path = 'answer') {
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `${path} must be an object`;
    for (const key of schema.required || []) if (!(key in value)) return `${path}.${key} is missing`;
    for (const [key, sub] of Object.entries(schema.properties || {})) {
      if (key in value) { const e = check(value[key], sub, `${path}.${key}`); if (e) return e; }
    }
    return null;
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return `${path} must be a list`;
    for (let i = 0; i < value.length; i++) { const e = check(value[i], schema.items, `${path}[${i}]`); if (e) return e; }
    return null;
  }
  if (typeof value !== schema.type) return `${path} must be a ${schema.type}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path} must be one of ${schema.enum.join(', ')}`;
  return null;
}
