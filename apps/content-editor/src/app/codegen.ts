/** Serialises plain JSON-like values to formatted TypeScript literals (single quotes, 2-space indent, trailing commas). */
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function str(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '')}'`;
}

export function toTs(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent + 1);
  const end = '  '.repeat(indent);
  if (value === null) return 'null';
  if (typeof value === 'string') return str(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    const simple = value.every((v) => typeof v === 'string' || typeof v === 'number');
    if (simple) {
      const one = `[${value.map((v) => toTs(v)).join(', ')}]`;
      if (one.length + indent * 2 < 80) return one;
    }
    return `[\n${value.map((v) => pad + toTs(v, indent + 1) + ',').join('\n')}\n${end}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (!entries.length) return '{}';
    return `{\n${entries
      .map(([k, v]) => `${pad}${IDENT.test(k) ? k : str(k)}: ${toTs(v, indent + 1)},`)
      .join('\n')}\n${end}}`;
  }
  return 'undefined';
}

export function exportConst(name: string, type: string, value: unknown): string {
  return `export const ${name}: ${type} = ${toTs(value)};\n`;
}
