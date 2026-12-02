// R IntelliSense dictionary (Keywords, Packages, Base R, Stats, Graphics, ggplot2, dplyr)
export const R_COMPLETIONS = [
  // Keywords & Packages
  { name: 'function', type: 'kw', sig: 'function(args) { }', desc: 'Define function' },
  { name: 'if', type: 'kw', sig: 'if (cond) { }', desc: 'Conditional branch' },
  { name: 'else', type: 'kw', sig: 'else { }', desc: 'Else branch' },
  { name: 'for', type: 'kw', sig: 'for (i in seq) { }', desc: 'For loop' },
  { name: 'while', type: 'kw', sig: 'while (cond) { }', desc: 'While loop' },
  { name: 'repeat', type: 'kw', sig: 'repeat { }', desc: 'Repeat loop' },
  { name: 'return', type: 'kw', sig: 'return(value)', desc: 'Return value' },
  { name: 'TRUE', type: 'kw', sig: 'TRUE', desc: 'Logical true' },
  { name: 'FALSE', type: 'kw', sig: 'FALSE', desc: 'Logical false' },
  { name: 'NULL', type: 'kw', sig: 'NULL', desc: 'Null object' },
  { name: 'NA', type: 'kw', sig: 'NA', desc: 'Missing value' },
  { name: 'library', type: 'pkg', sig: 'library(package)', desc: 'Load R package' },
  { name: 'require', type: 'pkg', sig: 'require(package)', desc: 'Load package safely' },
  { name: 'install.packages', type: 'pkg', sig: 'install.packages("pkg")', desc: 'Install CRAN package' },

  // Base I/O & Utilities
  { name: 'read.csv', type: 'fn', sig: 'read.csv(file, header = TRUE, ...)', desc: 'Read CSV file into data frame' },
  { name: 'read.csv2', type: 'fn', sig: 'read.csv2(file, header = TRUE, ...)', desc: 'Read semicolon-delimited CSV' },
  { name: 'write.csv', type: 'fn', sig: 'write.csv(x, file, row.names = FALSE)', desc: 'Write data frame to CSV file' },
  { name: 'write.csv2', type: 'fn', sig: 'write.csv2(x, file)', desc: 'Write semicolon-delimited CSV' },
  { name: 'read.delim', type: 'fn', sig: 'read.delim(file, header = TRUE)', desc: 'Read tab-delimited file' },
  { name: 'read.table', type: 'fn', sig: 'read.table(file, header = FALSE, sep = "")', desc: 'Read tabular data file' },
  { name: 'write.table', type: 'fn', sig: 'write.table(x, file, sep = " ")', desc: 'Write tabular data to file' },
  { name: 'read_csv', type: 'fn', sig: 'read_csv(file, ...)', desc: 'readr: fast CSV reader' },
  { name: 'write_csv', type: 'fn', sig: 'write_csv(x, file)', desc: 'readr: fast CSV writer' },
  { name: 'fread', type: 'fn', sig: 'fread(input, ...)', desc: 'data.table: fast file reader' },
  { name: 'fwrite', type: 'fn', sig: 'fwrite(x, file)', desc: 'data.table: fast CSV writer' },
  { name: 'getwd', type: 'fn', sig: 'getwd()', desc: 'Get working directory' },
  { name: 'setwd', type: 'fn', sig: 'setwd(dir)', desc: 'Set working directory' },
  { name: 'list.files', type: 'fn', sig: 'list.files(path = ".")', desc: 'List files in directory' },
  { name: 'file.exists', type: 'fn', sig: 'file.exists(...)', desc: 'Check if file exists' },
  { name: 'print', type: 'fn', sig: 'print(x)', desc: 'Print object to console' },
  { name: 'cat', type: 'fn', sig: 'cat(..., sep = " ")', desc: 'Concatenate & print' },
  { name: 'paste', type: 'fn', sig: 'paste(..., sep = " ")', desc: 'Concatenate strings' },
  { name: 'paste0', type: 'fn', sig: 'paste0(...)', desc: 'Concatenate strings (no sep)' },
  { name: 'sprintf', type: 'fn', sig: 'sprintf(fmt, ...)', desc: 'C-style string formatting' },
  { name: 'message', type: 'fn', sig: 'message(...)', desc: 'Diagnostic message' },
  { name: 'warning', type: 'fn', sig: 'warning(...)', desc: 'Generate warning' },
  { name: 'stop', type: 'fn', sig: 'stop(...)', desc: 'Stop execution with error' },
  { name: 'set.seed', type: 'fn', sig: 'set.seed(seed)', desc: 'Set RNG seed' },
  { name: 'ls', type: 'fn', sig: 'ls()', desc: 'List objects in environment' },
  { name: 'rm', type: 'fn', sig: 'rm(...)', desc: 'Remove objects' },
  { name: 'class', type: 'fn', sig: 'class(x)', desc: 'Object class' },
  { name: 'typeof', type: 'fn', sig: 'typeof(x)', desc: 'Internal type of object' },
  { name: 'is.na', type: 'fn', sig: 'is.na(x)', desc: 'Test for missing values' },
  { name: 'is.null', type: 'fn', sig: 'is.null(x)', desc: 'Test for NULL' },
  { name: 'as.numeric', type: 'fn', sig: 'as.numeric(x)', desc: 'Coerce to numeric' },
  { name: 'as.character', type: 'fn', sig: 'as.character(x)', desc: 'Coerce to character' },
  { name: 'as.factor', type: 'fn', sig: 'as.factor(x)', desc: 'Coerce to factor' },
  { name: 'as.data.frame', type: 'fn', sig: 'as.data.frame(x)', desc: 'Coerce to data.frame' },

  // Statistics & Distributions
  { name: 'mean', type: 'fn', sig: 'mean(x, na.rm = FALSE)', desc: 'Arithmetic mean' },
  { name: 'median', type: 'fn', sig: 'median(x, na.rm = FALSE)', desc: 'Sample median' },
  { name: 'sd', type: 'fn', sig: 'sd(x, na.rm = FALSE)', desc: 'Standard deviation' },
  { name: 'var', type: 'fn', sig: 'var(x, y = NULL)', desc: 'Variance / covariance' },
  { name: 'IQR', type: 'fn', sig: 'IQR(x, na.rm = FALSE)', desc: 'Interquartile range' },
  { name: 'quantile', type: 'fn', sig: 'quantile(x, probs)', desc: 'Sample quantiles' },
  { name: 'summary', type: 'fn', sig: 'summary(object)', desc: 'Object summary' },
  { name: 'min', type: 'fn', sig: 'min(..., na.rm = FALSE)', desc: 'Minimum value' },
  { name: 'max', type: 'fn', sig: 'max(..., na.rm = FALSE)', desc: 'Maximum value' },
  { name: 'range', type: 'fn', sig: 'range(..., na.rm = FALSE)', desc: 'Min and max range' },
  { name: 'sum', type: 'fn', sig: 'sum(..., na.rm = FALSE)', desc: 'Sum of values' },
  { name: 'prod', type: 'fn', sig: 'prod(..., na.rm = FALSE)', desc: 'Product of values' },
  { name: 'cumsum', type: 'fn', sig: 'cumsum(x)', desc: 'Cumulative sum' },
  { name: 'round', type: 'fn', sig: 'round(x, digits = 0)', desc: 'Round numbers' },
  { name: 'abs', type: 'fn', sig: 'abs(x)', desc: 'Absolute value' },
  { name: 'sqrt', type: 'fn', sig: 'sqrt(x)', desc: 'Square root' },
  { name: 'log', type: 'fn', sig: 'log(x, base = exp(1))', desc: 'Logarithm' },
  { name: 'exp', type: 'fn', sig: 'exp(x)', desc: 'Exponential function' },
  { name: 'cor', type: 'fn', sig: 'cor(x, y = NULL)', desc: 'Correlation coefficient' },
  { name: 'cov', type: 'fn', sig: 'cov(x, y = NULL)', desc: 'Covariance' },
  { name: 'lm', type: 'fn', sig: 'lm(formula, data)', desc: 'Fit linear model' },
  { name: 'glm', type: 'fn', sig: 'glm(formula, family, data)', desc: 'Generalized linear model' },
  { name: 'predict', type: 'fn', sig: 'predict(object, newdata)', desc: 'Model predictions' },
  { name: 'coef', type: 'fn', sig: 'coef(object)', desc: 'Extract model coefficients' },
  { name: 'residuals', type: 'fn', sig: 'residuals(object)', desc: 'Extract model residuals' },
  { name: 't.test', type: 'fn', sig: 't.test(x, y = NULL)', desc: 'Student t-test' },
  { name: 'chisq.test', type: 'fn', sig: 'chisq.test(x, y = NULL)', desc: 'Chi-squared test' },
  { name: 'aov', type: 'fn', sig: 'aov(formula, data)', desc: 'Analysis of variance' },
  { name: 'shapiro.test', type: 'fn', sig: 'shapiro.test(x)', desc: 'Shapiro-Wilk normality test' },
  { name: 'rnorm', type: 'fn', sig: 'rnorm(n, mean = 0, sd = 1)', desc: 'Random normal deviates' },
  { name: 'dnorm', type: 'fn', sig: 'dnorm(x, mean = 0, sd = 1)', desc: 'Normal density' },
  { name: 'pnorm', type: 'fn', sig: 'pnorm(q, mean = 0, sd = 1)', desc: 'Normal CDF' },
  { name: 'qnorm', type: 'fn', sig: 'qnorm(p, mean = 0, sd = 1)', desc: 'Normal quantile' },
  { name: 'runif', type: 'fn', sig: 'runif(n, min = 0, max = 1)', desc: 'Random uniform deviates' },
  { name: 'rbinom', type: 'fn', sig: 'rbinom(n, size, prob)', desc: 'Random binomial deviates' },
  { name: 'rpois', type: 'fn', sig: 'rpois(n, lambda)', desc: 'Random Poisson deviates' },
  { name: 'sample', type: 'fn', sig: 'sample(x, size, replace = FALSE)', desc: 'Random sample' },

  // Data Structures & Manipulation
  { name: 'c', type: 'fn', sig: 'c(...)', desc: 'Combine values into vector' },
  { name: 'seq', type: 'fn', sig: 'seq(from, to, by)', desc: 'Generate sequence' },
  { name: 'rep', type: 'fn', sig: 'rep(x, times)', desc: 'Replicate elements' },
  { name: 'vector', type: 'fn', sig: 'vector(mode, length)', desc: 'Create empty vector' },
  { name: 'matrix', type: 'fn', sig: 'matrix(data, nrow, ncol)', desc: 'Create matrix' },
  { name: 'data.frame', type: 'fn', sig: 'data.frame(...)', desc: 'Create data frame' },
  { name: 'list', type: 'fn', sig: 'list(...)', desc: 'Create list' },
  { name: 'factor', type: 'fn', sig: 'factor(x, levels)', desc: 'Create categorical factor' },
  { name: 'table', type: 'fn', sig: 'table(...)', desc: 'Frequency contingency table' },
  { name: 'cbind', type: 'fn', sig: 'cbind(...)', desc: 'Combine by columns' },
  { name: 'rbind', type: 'fn', sig: 'rbind(...)', desc: 'Combine by rows' },
  { name: 'apply', type: 'fn', sig: 'apply(X, MARGIN, FUN)', desc: 'Apply function over margins' },
  { name: 'lapply', type: 'fn', sig: 'lapply(X, FUN)', desc: 'Apply function, return list' },
  { name: 'sapply', type: 'fn', sig: 'sapply(X, FUN)', desc: 'Apply function, simplify' },
  { name: 'tapply', type: 'fn', sig: 'tapply(X, INDEX, FUN)', desc: 'Apply function by group' },
  { name: 'subset', type: 'fn', sig: 'subset(x, subset, select)', desc: 'Subset data frame/vector' },
  { name: 'merge', type: 'fn', sig: 'merge(x, y, by)', desc: 'Merge two data frames' },
  { name: 'na.omit', type: 'fn', sig: 'na.omit(object)', desc: 'Remove NA observations' },
  { name: 'head', type: 'fn', sig: 'head(x, n = 6)', desc: 'First n rows/elements' },
  { name: 'tail', type: 'fn', sig: 'tail(x, n = 6)', desc: 'Last n rows/elements' },
  { name: 'str', type: 'fn', sig: 'str(object)', desc: 'Compactly display structure' },
  { name: 'dim', type: 'fn', sig: 'dim(x)', desc: 'Dimensions of object' },
  { name: 'nrow', type: 'fn', sig: 'nrow(x)', desc: 'Number of rows' },
  { name: 'ncol', type: 'fn', sig: 'ncol(x)', desc: 'Number of columns' },
  { name: 'names', type: 'fn', sig: 'names(x)', desc: 'Get/set object names' },
  { name: 'colnames', type: 'fn', sig: 'colnames(x)', desc: 'Get/set column names' },
  { name: 'rownames', type: 'fn', sig: 'rownames(x)', desc: 'Get/set row names' },
  { name: 'length', type: 'fn', sig: 'length(x)', desc: 'Length of vector/list' },
  { name: 'which', type: 'fn', sig: 'which(x)', desc: 'Indices where TRUE' },
  { name: 'ifelse', type: 'fn', sig: 'ifelse(test, yes, no)', desc: 'Vectorized if-else' },
  { name: 'sort', type: 'fn', sig: 'sort(x, decreasing = FALSE)', desc: 'Sort vector' },
  { name: 'order', type: 'fn', sig: 'order(...)', desc: 'Ordering permutation' },
  { name: 'unique', type: 'fn', sig: 'unique(x)', desc: 'Extract unique elements' },
  { name: 'det', type: 'fn', sig: 'det(x)', desc: 'Matrix determinant' },
  { name: 'solve', type: 'fn', sig: 'solve(a, b)', desc: 'Solve linear system / inverse' },
  { name: 'eigen', type: 'fn', sig: 'eigen(x)', desc: 'Eigenvalues & eigenvectors' },

  // Plotting (Base R & ggplot2)
  { name: 'plot', type: 'fn', sig: 'plot(x, y, type = "p")', desc: 'Generic X-Y plotting' },
  { name: 'hist', type: 'fn', sig: 'hist(x, breaks = "Sturges")', desc: 'Histogram' },
  { name: 'boxplot', type: 'fn', sig: 'boxplot(x, ...)', desc: 'Box-and-whisker plot' },
  { name: 'barplot', type: 'fn', sig: 'barplot(height, ...)', desc: 'Bar plot' },
  { name: 'pie', type: 'fn', sig: 'pie(x, labels)', desc: 'Pie chart' },
  { name: 'lines', type: 'fn', sig: 'lines(x, y, ...)', desc: 'Add connected line segments' },
  { name: 'points', type: 'fn', sig: 'points(x, y, ...)', desc: 'Add points to plot' },
  { name: 'abline', type: 'fn', sig: 'abline(a, b, h, v)', desc: 'Add straight line to plot' },
  { name: 'legend', type: 'fn', sig: 'legend(x, legend, col)', desc: 'Add legend to plot' },
  { name: 'par', type: 'fn', sig: 'par(...)', desc: 'Set/query graphical params' },
  { name: 'curve', type: 'fn', sig: 'curve(expr, from, to)', desc: 'Draw function curve' },
  { name: 'grid', type: 'fn', sig: 'grid(nx = NULL, ny = NULL)', desc: 'Add grid to plot' },
  { name: 'ggplot', type: 'fn', sig: 'ggplot(data, aes(...))', desc: 'Initialize ggplot2 object' },
  { name: 'aes', type: 'fn', sig: 'aes(x, y, color, fill)', desc: 'Aesthetic mappings' },
  { name: 'geom_point', type: 'fn', sig: 'geom_point(...)', desc: 'Scatterplot layer' },
  { name: 'geom_line', type: 'fn', sig: 'geom_line(...)', desc: 'Line plot layer' },
  { name: 'geom_bar', type: 'fn', sig: 'geom_bar(...)', desc: 'Bar chart layer' },
  { name: 'geom_col', type: 'fn', sig: 'geom_col(...)', desc: 'Column chart layer' },
  { name: 'geom_histogram', type: 'fn', sig: 'geom_histogram(bins = 30)', desc: 'Histogram layer' },
  { name: 'geom_boxplot', type: 'fn', sig: 'geom_boxplot(...)', desc: 'Boxplot layer' },
  { name: 'geom_smooth', type: 'fn', sig: 'geom_smooth(method = "lm")', desc: 'Smoothed conditional mean' },
  { name: 'theme_minimal', type: 'fn', sig: 'theme_minimal()', desc: 'Minimal ggplot2 theme' },
  { name: 'labs', type: 'fn', sig: 'labs(title, x, y)', desc: 'Modify plot labels' },

  // dplyr
  { name: 'filter', type: 'fn', sig: 'filter(.data, ...)', desc: 'Keep rows matching condition' },
  { name: 'select', type: 'fn', sig: 'select(.data, ...)', desc: 'Select columns by name' },
  { name: 'mutate', type: 'fn', sig: 'mutate(.data, ...)', desc: 'Create or modify columns' },
  { name: 'summarize', type: 'fn', sig: 'summarize(.data, ...)', desc: 'Summarize down to one row' },
  { name: 'group_by', type: 'fn', sig: 'group_by(.data, ...)', desc: 'Group data by variables' },
  { name: 'arrange', type: 'fn', sig: 'arrange(.data, ...)', desc: 'Order rows by column values' },
  { name: 'distinct', type: 'fn', sig: 'distinct(.data, ...)', desc: 'Keep distinct/unique rows' },
  { name: 'left_join', type: 'fn', sig: 'left_join(x, y, by)', desc: 'Left join two tables' },

  // tidyr
  { name: 'pivot_longer', type: 'fn', sig: 'pivot_longer(data, cols, names_to, values_to)', desc: 'tidyr: pivot wide to long' },
  { name: 'pivot_wider', type: 'fn', sig: 'pivot_wider(data, names_from, values_from)', desc: 'tidyr: pivot long to wide' },
  { name: 'separate', type: 'fn', sig: 'separate(data, col, into, sep)', desc: 'tidyr: split column into multiple' },
  { name: 'unite', type: 'fn', sig: 'unite(data, col, ..., sep)', desc: 'tidyr: combine columns into one' },
  { name: 'drop_na', type: 'fn', sig: 'drop_na(data, ...)', desc: 'tidyr: drop rows with NA values' },
  { name: 'replace_na', type: 'fn', sig: 'replace_na(data, replace)', desc: 'tidyr: replace NAs with values' },
  { name: 'fill', type: 'fn', sig: 'fill(data, ..., .direction)', desc: 'tidyr: fill missing values' },
];

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractLocalSymbols(code) {
  const symbols = [];
  const seen = new Set();
  const assignRegex = /\b([a-zA-Z.][a-zA-Z0-9_.]*)\s*(?:<-|=)\s*(function\s*\()?/g;
  let match;
  while ((match = assignRegex.exec(code)) !== null) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      const isFn = Boolean(match[2]);
      symbols.push({
        name,
        type: isFn ? 'fn' : 'var',
        sig: isFn ? `${name}()` : name,
        desc: isFn ? 'Local function' : 'Local variable',
      });
    }
  }
  return symbols;
}

const BADGE_CLASSES = {
  fn: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  var: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  kw: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
  pkg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
};

export function rHintProvider(cm) {
  const cur = cm.getCursor();
  const line = cm.getLine(cur.line);
  let start = cur.ch;
  while (start > 0 && /[a-zA-Z0-9_.]/.test(line.charAt(start - 1))) {
    start--;
  }
  const word = line.slice(start, cur.ch);
  if (!word) return null;

  const lower = word.toLowerCase();
  const combined = [...extractLocalSymbols(cm.getValue()), ...R_COMPLETIONS];
  const seen = new Set();
  const list = [];

  for (const item of combined) {
    if (seen.has(item.name)) continue;
    if (!item.name.toLowerCase().startsWith(lower)) continue;
    seen.add(item.name);
    list.push({
      text: item.name,
      itemData: item,
      hint: (editor, self, data) => {
        const isFn = data.itemData.type === 'fn' || data.itemData.type === 'pkg';
        const insertText = isFn ? `${data.text}()` : data.text;
        editor.replaceRange(insertText, self.from, self.to, 'complete');
        if (isFn) {
          const pos = editor.getCursor();
          editor.setCursor({ line: pos.line, ch: pos.ch - 1 });
        }
      },
      render: (el, self, data) => {
        const d = data.itemData;
        const badgeCls = BADGE_CLASSES[d.type] || BADGE_CLASSES.fn;
        el.innerHTML = `
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-1.5 py-0.5 text-[10px] rounded border ${badgeCls} font-semibold shrink-0">${d.type}</span>
            <span class="font-semibold text-white truncate">${escapeHtml(d.name)}</span>
          </div>
          <span class="text-[11px] text-neutral-400 truncate max-w-[180px]">${escapeHtml(d.desc)}</span>
        `;
      },
    });
  }

  if (list.length === 0) return null;
  return {
    list: list.slice(0, 14),
    from: window.CodeMirror.Pos(cur.line, start),
    to: window.CodeMirror.Pos(cur.line, cur.ch),
  };
}
