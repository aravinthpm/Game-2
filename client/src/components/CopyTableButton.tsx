import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

type Cell = string | number;

interface CopyTableButtonProps {
  headers: string[];
  rows: Cell[][];
  label?: string;
}

export function CopyTableButton({
  headers,
  rows,
  label = 'Copy Table (Excel/Sheets)',
}: CopyTableButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const tsv = [
      headers.join('\t'),
      ...rows.map((r) =>
        r.map((c) => String(c).replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t')
      ),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-600" />
          <span className="text-emerald-700">Copied TSV!</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5 text-slate-500" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
