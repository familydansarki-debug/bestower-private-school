import React, { useState } from 'react';
import { Delete } from 'lucide-react';

// Safe recursive-descent math expression evaluator (no eval / Function)
function evaluateMathExpression(expr: string, angleUnit: 'DEG' | 'RAD'): number {
  const sanitized = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, `(${Math.PI})`)
    .replace(/\be\b/g, `(${Math.E})`)
    .replace(/\s+/g, '');

  let pos = 0;

  const peek = () => sanitized[pos];
  const consume = () => sanitized[pos++];

  const parseExpression = (): number => {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePower();
      if (op === '/' && right === 0) throw new Error('Division by zero');
      val = op === '*' ? val * right : val / right;
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (peek() === ')') consume();
      return val;
    }

    // Check functions: sin, cos, tan, log, ln, sqrt
    const remaining = sanitized.slice(pos);
    const fnMatch = remaining.match(/^(sin|cos|tan|log|ln|sqrt)\(/);
    if (fnMatch) {
      const fnName = fnMatch[1];
      pos += fnName.length + 1; // skip fnName + '('
      const arg = parseExpression();
      if (peek() === ')') consume();
      const toRad = angleUnit === 'DEG' ? (arg * Math.PI) / 180 : arg;
      switch (fnName) {
        case 'sin':
          return Math.sin(toRad);
        case 'cos':
          return Math.cos(toRad);
        case 'tan':
          return Math.tan(toRad);
        case 'log':
          if (arg <= 0) throw new Error('Domain error');
          return Math.log10(arg);
        case 'ln':
          if (arg <= 0) throw new Error('Domain error');
          return Math.log(arg);
        case 'sqrt':
          if (arg < 0) throw new Error('Domain error');
          return Math.sqrt(arg);
      }
    }

    // Parse number
    const numMatch = sanitized.slice(pos).match(/^(\d+(\.\d*)?|\.\d+)/);
    if (numMatch) {
      pos += numMatch[0].length;
      return parseFloat(numMatch[0]);
    }

    throw new Error('Invalid syntax');
  };

  if (!sanitized) return 0;
  const result = parseExpression();
  if (pos < sanitized.length) throw new Error('Unexpected character');
  if (!Number.isFinite(result)) throw new Error('Math error');
  return result;
}

export const ScientificCalculator: React.FC = () => {
  const [expression, setExpression] = useState('');
  const [displayResult, setDisplayResult] = useState<string>('0');
  const [angleUnit, setAngleUnit] = useState<'DEG' | 'RAD'>('DEG');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const append = (token: string) => {
    setErrorMsg(null);
    setExpression((prev) => prev + token);
  };

  const clearAll = () => {
    setExpression('');
    setDisplayResult('0');
    setErrorMsg(null);
  };

  const backspace = () => {
    setErrorMsg(null);
    setExpression((prev) => prev.slice(0, -1));
  };

  const evaluate = () => {
    if (!expression.trim()) return;
    try {
      const val = evaluateMathExpression(expression, angleUnit);
      const formatted = Number.isInteger(val) ? String(val) : String(Number(val.toPrecision(10)));
      setDisplayResult(formatted);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    }
  };

  const buttons: { label: string; token: string; variant?: 'op' | 'fn' }[] = [
    { label: 'sin', token: 'sin(', variant: 'fn' },
    { label: 'cos', token: 'cos(', variant: 'fn' },
    { label: 'tan', token: 'tan(', variant: 'fn' },
    { label: '√', token: 'sqrt(', variant: 'fn' },
    { label: 'log', token: 'log(', variant: 'fn' },
    { label: 'ln', token: 'ln(', variant: 'fn' },
    { label: '(', token: '(', variant: 'fn' },
    { label: ')', token: ')', variant: 'fn' },
    { label: '7', token: '7' },
    { label: '8', token: '8' },
    { label: '9', token: '9' },
    { label: '÷', token: '÷', variant: 'op' },
    { label: '4', token: '4' },
    { label: '5', token: '5' },
    { label: '6', token: '6' },
    { label: '×', token: '×', variant: 'op' },
    { label: '1', token: '1' },
    { label: '2', token: '2' },
    { label: '3', token: '3' },
    { label: '-', token: '-', variant: 'op' },
    { label: '0', token: '0' },
    { label: '.', token: '.' },
    { label: '^', token: '^', variant: 'op' },
    { label: '+', token: '+', variant: 'op' },
    { label: 'π', token: 'π', variant: 'fn' },
    { label: 'e', token: 'e', variant: 'fn' },
  ];

  return (
    <div className="bg-white border border-sky-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800">Scientific Calculator</span>
        <button
          type="button"
          onClick={() => setAngleUnit((u) => (u === 'DEG' ? 'RAD' : 'DEG'))}
          className="px-2 py-0.5 text-xs font-mono font-medium bg-sky-100 text-sky-800 rounded hover:bg-sky-200 cursor-pointer"
        >
          {angleUnit}
        </button>
      </div>

      <div className="bg-sky-50/60 border border-sky-200 rounded-lg p-3 text-right space-y-1">
        <div className="font-mono text-xs text-slate-500 min-h-[16px] truncate">
          {expression || '0'}
        </div>
        <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums truncate">
          {errorMsg ? <span className="text-red-600 text-sm">{errorMsg}</span> : displayResult}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {buttons.map((b) => (
          <button
            key={b.label}
            type="button"
            onClick={() => append(b.token)}
            className={`py-2 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
              b.variant === 'op'
                ? 'bg-sky-100/70 border-sky-200 text-sky-900 hover:bg-sky-200/70'
                : b.variant === 'fn'
                ? 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                : 'bg-white border-sky-200 text-slate-900 hover:bg-sky-50'
            }`}
          >
            {b.label}
          </button>
        ))}

        <button
          type="button"
          onClick={backspace}
          aria-label="Backspace"
          className="py-2 flex items-center justify-center text-xs font-medium rounded-md border border-sky-200 bg-white text-slate-700 hover:bg-sky-50 cursor-pointer"
        >
          <Delete className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={clearAll}
          className="py-2 text-xs font-mono font-medium rounded-md border border-sky-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
        >
          AC
        </button>
      </div>

      <button
        type="button"
        onClick={evaluate}
        className="w-full py-2 bg-sky-600 text-white text-sm font-mono font-semibold rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
      >
        = Compute
      </button>
    </div>
  );
};
