/**
 * Parse CSV/TSV text into headers and rows (handles RFC-4180 quotes, CRLF, and UTF-8 BOM).
 */
export function parseCsv(text, { delimiter = ',', maxRows = 500 } = {}) {
  if (!text) return { headers: [], rows: [], totalRows: 0, truncated: false };

  // Strip UTF-8 BOM commonly added by Excel
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;
  let totalDataRows = 0;
  let truncated = false;

  const pushRow = () => {
    // Skip a single trailing blank line
    if (currentRow.length === 1 && currentRow[0] === '' && rows.length > 0) {
      currentRow = [];
      return;
    }
    if (rows.length === 0) {
      rows.push(currentRow);
    } else {
      totalDataRows++;
      if (totalDataRows <= maxRows) {
        rows.push(currentRow);
      } else {
        truncated = true;
      }
    }
    currentRow = [];
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i++;
      currentRow.push(currentCell);
      currentCell = '';
      pushRow();
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      currentCell = '';
      pushRow();
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    pushRow();
  }

  if (rows.length === 0) {
    return { headers: [], rows: [], totalRows: 0, truncated: false };
  }

  const headers = rows[0];
  const dataRows = rows.slice(1);
  return { headers, rows: dataRows, totalRows: totalDataRows, truncated };
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const R_RESERVED = new Set([
  'if', 'else', 'repeat', 'while', 'function', 'for', 'in', 'next', 'break',
  'TRUE', 'FALSE', 'NULL', 'Inf', 'NaN', 'NA', 'NA_integer_', 'NA_real_',
  'NA_complex_', 'NA_character_',
]);

/**
 * Convert a filename like "my-sales (2025).csv" into a valid R identifier.
 */
export function toSafeRVarName(filename) {
  const base = String(filename).replace(/\.[^.]+$/, '');
  let clean = base.replace(/[^a-zA-Z0-9_.]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (!clean || /^[0-9]/.test(clean) || /^\.[0-9]/.test(clean) || R_RESERVED.has(clean)) {
    clean = clean ? `df_${clean}` : 'dataset';
  }
  return clean;
}

export function escapeRString(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function isCsvFilename(name) {
  const lower = String(name || '').toLowerCase();
  return lower.endsWith('.csv') || lower.endsWith('.tsv');
}
