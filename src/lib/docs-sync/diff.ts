export interface Aba1DiffResult {
  hasChanges: boolean;
  removedLines: string[];
  addedLines: string[];
  summaryPatch: string;
}

type DiffOp =
  | { kind: 'equal'; line: string }
  | { kind: 'remove'; line: string }
  | { kind: 'add'; line: string };

function normalizeSemanticLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .filter((line) => line.trim().length > 0);
}

function lcsDiff(prevLines: string[], currLines: string[]): DiffOp[] {
  let prefix = 0;
  while (
    prefix < prevLines.length &&
    prefix < currLines.length &&
    prevLines[prefix] === currLines[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < prevLines.length - prefix &&
    suffix < currLines.length - prefix &&
    prevLines[prevLines.length - 1 - suffix] ===
      currLines[currLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const ops: DiffOp[] = [];
  for (let i = 0; i < prefix; i += 1) {
    ops.push({ kind: 'equal', line: prevLines[i] });
  }

  const prevMid = prevLines.slice(prefix, prevLines.length - suffix);
  const currMid = currLines.slice(prefix, currLines.length - suffix);
  const m = prevMid.length;
  const n = currMid.length;

  if (m === 0 && n === 0) {
    // Only equal lines
  } else if (m === 0) {
    for (const line of currMid) ops.push({ kind: 'add', line });
  } else if (n === 0) {
    for (const line of prevMid) ops.push({ kind: 'remove', line });
  } else if (m * n <= 2_000_000) {
    // Standard bottom-up LCS DP table
    const cols = n + 1;
    const dp = new Int32Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (prevMid[i] === currMid[j]) {
          dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
        } else {
          const down = dp[(i + 1) * cols + j];
          const right = dp[i * cols + (j + 1)];
          dp[i * cols + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (prevMid[i] === currMid[j]) {
        ops.push({ kind: 'equal', line: prevMid[i] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        ops.push({ kind: 'remove', line: prevMid[i] });
        i += 1;
      } else {
        ops.push({ kind: 'add', line: currMid[j] });
        j += 1;
      }
    }
    while (i < m) {
      ops.push({ kind: 'remove', line: prevMid[i] });
      i += 1;
    }
    while (j < n) {
      ops.push({ kind: 'add', line: currMid[j] });
      j += 1;
    }
  } else {
    // Bounded fallback for extremely large documents
    const currCounts = new Map<string, number>();
    for (const line of currMid) {
      currCounts.set(line, (currCounts.get(line) ?? 0) + 1);
    }
    const prevCounts = new Map<string, number>();
    for (const line of prevMid) {
      prevCounts.set(line, (prevCounts.get(line) ?? 0) + 1);
    }

    for (const line of prevMid) {
      const remaining = currCounts.get(line) ?? 0;
      if (remaining > 0) {
        currCounts.set(line, remaining - 1);
      } else {
        ops.push({ kind: 'remove', line });
      }
    }
    for (const line of currMid) {
      const remaining = prevCounts.get(line) ?? 0;
      if (remaining > 0) {
        prevCounts.set(line, remaining - 1);
        ops.push({ kind: 'equal', line });
      } else {
        ops.push({ kind: 'add', line });
      }
    }
  }

  for (let i = prevLines.length - suffix; i < prevLines.length; i += 1) {
    ops.push({ kind: 'equal', line: prevLines[i] });
  }

  return ops;
}

function formatPatchWithContext(ops: DiffOp[], contextLines = 2): string {
  const changedIndices: number[] = [];
  for (let i = 0; i < ops.length; i += 1) {
    if (ops[i].kind !== 'equal') {
      changedIndices.push(i);
    }
  }

  if (changedIndices.length === 0) {
    return '';
  }

  const included = new Set<number>();
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(ops.length - 1, idx + contextLines);
    for (let k = start; k <= end; k += 1) {
      included.add(k);
    }
  }

  const sortedIndices = Array.from(included).sort((a, b) => a - b);
  const patchLines: string[] = [];
  let prevIdx = -2;

  for (const idx of sortedIndices) {
    if (prevIdx !== -2 && idx > prevIdx + 1) {
      patchLines.push('@@ ... @@');
    }
    const op = ops[idx];
    if (op.kind === 'equal') {
      patchLines.push(`  ${op.line}`);
    } else if (op.kind === 'remove') {
      patchLines.push(`- ${op.line}`);
    } else {
      patchLines.push(`+ ${op.line}`);
    }
    prevIdx = idx;
  }

  return patchLines.join('\n');
}

/**
 * Computes a line-level diff between two snapshots of Tab 1 (Aba 1) prose,
 * ignoring CRLF, trailing-whitespace, and blank-line-only differences.
 */
export function computeAba1Diff(
  previousText: string,
  currentText: string
): Aba1DiffResult {
  const prevLines = normalizeSemanticLines(previousText);
  const currLines = normalizeSemanticLines(currentText);

  const ops = lcsDiff(prevLines, currLines);
  const removedLines: string[] = [];
  const addedLines: string[] = [];

  for (const op of ops) {
    if (op.kind === 'remove') {
      removedLines.push(op.line);
    } else if (op.kind === 'add') {
      addedLines.push(op.line);
    }
  }

  const hasChanges = removedLines.length > 0 || addedLines.length > 0;
  const summaryPatch = hasChanges ? formatPatchWithContext(ops) : '';

  return {
    hasChanges,
    removedLines,
    addedLines,
    summaryPatch,
  };
}
