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

export function isRFilename(name) {
  return /\.r$/i.test(String(name || ''));
}

export function getFileExtension(name) {
  const clean = String(name || '').trim();
  const idx = clean.lastIndexOf('.');
  return idx > 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

const FORMAT_SPECS = {
  // A. Text and Spreadsheet Files
  csv: {
    badge: 'CSV',
    category: 'tabular',
    editable: true,
    preview: 'csv',
    mime: 'text/csv;charset=utf-8',
    pkg: null,
    load: (v, f) => `${v} <- read.csv("${f}")\nstr(${v})`,
  },
  tsv: {
    badge: 'TSV',
    category: 'tabular',
    editable: true,
    preview: 'csv',
    mime: 'text/tab-separated-values;charset=utf-8',
    pkg: null,
    load: (v, f) => `${v} <- read.delim("${f}")\nstr(${v})`,
  },
  xlsx: {
    badge: 'XLSX',
    category: 'tabular',
    editable: false,
    preview: null,
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pkg: 'readxl',
    load: (v, f) => `${v} <- readxl::read_excel("${f}")\nstr(${v})`,
  },
  xls: {
    badge: 'XLS',
    category: 'tabular',
    editable: false,
    preview: null,
    mime: 'application/vnd.ms-excel',
    pkg: 'readxl',
    load: (v, f) => `${v} <- readxl::read_excel("${f}")\nstr(${v})`,
  },
  txt: {
    badge: 'TXT',
    category: 'text',
    editable: true,
    preview: 'text',
    mime: 'text/plain;charset=utf-8',
    pkg: null,
    load: (v, f) => `${v} <- readLines("${f}", warn = FALSE)\nstr(${v})`,
  },

  // B. Structured Data Formats
  json: {
    badge: 'JSON',
    category: 'structured',
    editable: true,
    preview: 'text',
    mime: 'application/json;charset=utf-8',
    pkg: 'jsonlite',
    load: (v, f) => `${v} <- jsonlite::fromJSON("${f}")\nstr(${v})`,
  },
  xml: {
    badge: 'XML',
    category: 'structured',
    editable: true,
    preview: 'text',
    mime: 'application/xml;charset=utf-8',
    pkg: 'xml2',
    load: (v, f) => `${v} <- xml2::read_xml("${f}")\nprint(${v})`,
  },
  yaml: {
    badge: 'YAML',
    category: 'structured',
    editable: true,
    preview: 'text',
    mime: 'text/yaml;charset=utf-8',
    pkg: 'yaml',
    load: (v, f) => `${v} <- yaml::read_yaml("${f}")\nstr(${v})`,
  },
  yml: {
    badge: 'YAML',
    category: 'structured',
    editable: true,
    preview: 'text',
    mime: 'text/yaml;charset=utf-8',
    pkg: 'yaml',
    load: (v, f) => `${v} <- yaml::read_yaml("${f}")\nstr(${v})`,
  },
  html: {
    badge: 'HTML',
    category: 'structured',
    editable: true,
    preview: 'text',
    mime: 'text/html;charset=utf-8',
    pkg: 'xml2',
    load: (v, f) => `${v} <- xml2::read_html("${f}")\nprint(${v})`,
  },
  htm: {
    badge: 'HTML',
    category: 'structured',
    editable: true,
    preview: 'text',
    mime: 'text/html;charset=utf-8',
    pkg: 'xml2',
    load: (v, f) => `${v} <- xml2::read_html("${f}")\nprint(${v})`,
  },
  parquet: {
    badge: 'PARQUET',
    category: 'tabular',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: 'nanoparquet',
    load: (v, f) => `${v} <- nanoparquet::read_parquet("${f}")\nstr(${v})`,
  },
  feather: {
    badge: 'FEATHER',
    category: 'tabular',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: 'nanoarrow',
    load: (v, f) => `${v} <- as.data.frame(nanoarrow::read_nanoarrow("${f}"))\nstr(${v})`,
  },
  rds: {
    badge: 'RDS',
    category: 'rdata',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: null,
    load: (v, f) => `${v} <- readRDS("${f}")\nstr(${v})`,
  },
  rdata: {
    badge: 'RDATA',
    category: 'rdata',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: null,
    load: (_v, f) => `loaded_objects <- load("${f}", envir = .GlobalEnv)\nprint(loaded_objects)`,
  },
  rda: {
    badge: 'RDATA',
    category: 'rdata',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: null,
    load: (_v, f) => `loaded_objects <- load("${f}", envir = .GlobalEnv)\nprint(loaded_objects)`,
  },

  // C. Other Data Formats
  png: {
    badge: 'PNG',
    category: 'media',
    editable: false,
    preview: 'image',
    mime: 'image/png',
    pkg: 'png',
    load: (v, f) => `${v} <- png::readPNG("${f}")\nstr(${v})`,
  },
  jpg: {
    badge: 'JPEG',
    category: 'media',
    editable: false,
    preview: 'image',
    mime: 'image/jpeg',
    pkg: 'jpeg',
    load: (v, f) => `${v} <- jpeg::readJPEG("${f}")\nstr(${v})`,
  },
  jpeg: {
    badge: 'JPEG',
    category: 'media',
    editable: false,
    preview: 'image',
    mime: 'image/jpeg',
    pkg: 'jpeg',
    load: (v, f) => `${v} <- jpeg::readJPEG("${f}")\nstr(${v})`,
  },
  tiff: {
    badge: 'TIFF',
    category: 'media',
    editable: false,
    preview: null,
    mime: 'image/tiff',
    pkg: 'tiff',
    load: (v, f) => `${v} <- tiff::readTIFF("${f}")\nstr(${v})`,
  },
  tif: {
    badge: 'TIFF',
    category: 'media',
    editable: false,
    preview: null,
    mime: 'image/tiff',
    pkg: 'tiff',
    load: (v, f) => `${v} <- tiff::readTIFF("${f}")\nstr(${v})`,
  },
  wav: {
    badge: 'WAV',
    category: 'media',
    editable: false,
    preview: 'audio',
    mime: 'audio/wav',
    pkg: 'tuneR',
    load: (v, f) => `${v} <- tuneR::readWave("${f}")\nprint(${v})`,
  },
  mp3: {
    badge: 'MP3',
    category: 'media',
    editable: false,
    preview: 'audio',
    mime: 'audio/mpeg',
    pkg: 'tuneR',
    load: (v, f) => `${v} <- tuneR::readMP3("${f}")\nprint(${v})`,
  },
  shp: {
    badge: 'SHP',
    category: 'geo',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: 'sf',
    load: (v, f) => `${v} <- sf::st_read("${f}")\nprint(${v})`,
  },
  geojson: {
    badge: 'GEOJSON',
    category: 'geo',
    editable: true,
    preview: 'text',
    mime: 'application/geo+json;charset=utf-8',
    pkg: 'sf',
    load: (v, f) => `${v} <- sf::st_read("${f}")\nprint(${v})`,
  },
  kml: {
    badge: 'KML',
    category: 'geo',
    editable: true,
    preview: 'text',
    mime: 'application/vnd.google-earth.kml+xml;charset=utf-8',
    pkg: 'sf',
    load: (v, f) => `${v} <- sf::st_read("${f}")\nprint(${v})`,
  },
  sav: {
    badge: 'SPSS',
    category: 'stats',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: 'haven',
    load: (v, f) => `${v} <- haven::read_sav("${f}")\nstr(${v})`,
  },
  dta: {
    badge: 'STATA',
    category: 'stats',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: 'haven',
    load: (v, f) => `${v} <- haven::read_dta("${f}")\nstr(${v})`,
  },
  sas7bdat: {
    badge: 'SAS',
    category: 'stats',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: 'haven',
    load: (v, f) => `${v} <- haven::read_sas("${f}")\nstr(${v})`,
  },
  h5: {
    badge: 'HDF5',
    category: 'scientific',
    editable: false,
    preview: null,
    mime: 'application/x-hdf5',
    pkg: 'hdf5r',
    load: (v, f) => `${v} <- hdf5r::H5File$new("${f}", mode = "r")\nprint(${v})`,
  },
  hdf5: {
    badge: 'HDF5',
    category: 'scientific',
    editable: false,
    preview: null,
    mime: 'application/x-hdf5',
    pkg: 'hdf5r',
    load: (v, f) => `${v} <- hdf5r::H5File$new("${f}", mode = "r")\nprint(${v})`,
  },
  nc: {
    badge: 'NETCDF',
    category: 'scientific',
    editable: false,
    preview: null,
    mime: 'application/x-netcdf',
    pkg: 'hdf5r',
    load: (v, f) => `${v} <- hdf5r::H5File$new("${f}", mode = "r")\nprint(${v})`,
  },

  // Common sidecar & text files
  dbf: { badge: 'DBF', category: 'geo', editable: false, preview: null, mime: 'application/octet-stream', pkg: null, load: null },
  shx: { badge: 'SHX', category: 'geo', editable: false, preview: null, mime: 'application/octet-stream', pkg: null, load: null },
  prj: { badge: 'PRJ', category: 'geo', editable: true, preview: 'text', mime: 'text/plain;charset=utf-8', pkg: null, load: null },
  cpg: { badge: 'CPG', category: 'geo', editable: true, preview: 'text', mime: 'text/plain;charset=utf-8', pkg: null, load: null },
  md: { badge: 'MD', category: 'text', editable: true, preview: 'text', mime: 'text/markdown;charset=utf-8', pkg: null, load: null },
  log: { badge: 'LOG', category: 'text', editable: true, preview: 'text', mime: 'text/plain;charset=utf-8', pkg: null, load: null },
  r: { badge: 'R', category: 'rdata', editable: true, preview: 'text', mime: 'text/plain;charset=utf-8', pkg: null, load: (_v, f) => `source("${f}")` },
};

export function getFileFormat(filename) {
  const ext = getFileExtension(filename);
  const spec = FORMAT_SPECS[ext];
  if (spec) return { ext, ...spec };
  return {
    ext,
    badge: ext ? ext.toUpperCase().slice(0, 7) : 'FILE',
    category: 'other',
    editable: false,
    preview: null,
    mime: 'application/octet-stream',
    pkg: null,
    load: null,
  };
}
