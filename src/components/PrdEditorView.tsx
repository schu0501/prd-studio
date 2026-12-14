import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Columns2, Edit3, Eye, Save } from 'lucide-react';
import type { PrdProject } from '../types';
import { buildFullPrdMarkdown } from '../utils/prdExport';

type EditorMode = 'edit' | 'split' | 'preview';

interface PrdEditorViewProps {
  project: PrdProject;
  prdDraft: string;
  prdDirty: boolean;
  savingPrd: boolean;
  onChangeDraft: (next: string) => void;
  onSavePrd: () => void;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<Fragment key={`t-${keyIdx++}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code key={`c-${keyIdx++}`} className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(<Fragment key={`e-${keyIdx++}`}>{text.slice(lastIndex)}</Fragment>);
  }
  return tokens;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(line.trim());
}

function MarkdownPreview({ content }: { content: string }) {
  const blocks = useMemo(() => {
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const nodes: ReactNode[] = [];
    let i = 0;
    let key = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      if (trimmed.startsWith('```')) {
        const lang = trimmed.slice(3).trim();
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        nodes.push(
          <div key={`code-${key++}`} className="my-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {lang && (
              <div className="border-b border-slate-800 px-3 py-1 font-mono text-[10px] uppercase text-slate-500">
                {lang}
              </div>
            )}
            <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-slate-200">
              <code>{codeLines.join('\n')}</code>
            </pre>
          </div>
        );
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        nodes.push(<hr key={`hr-${key++}`} className="my-4 border-slate-800" />);
        i += 1;
        continue;
      }

      const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const body = headingMatch[2];
        const cls =
          level === 1
            ? 'mt-4 mb-2 text-lg font-bold text-slate-100 border-b border-slate-800 pb-1.5'
            : level === 2
              ? 'mt-4 mb-2 text-base font-bold text-indigo-200'
              : level === 3
                ? 'mt-3 mb-1.5 text-sm font-semibold text-slate-100'
                : 'mt-2.5 mb-1 text-xs font-semibold text-slate-200';
        nodes.push(
          <div key={`h-${key++}`} className={cls}>
            {renderInlineMarkdown(body)}
          </div>
        );
        i += 1;
        continue;
      }

      if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = splitTableRow(lines[i]);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          rows.push(splitTableRow(lines[i]));
          i += 1;
        }
        nodes.push(
          <div key={`tbl-${key++}`} className="my-3 overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-950 text-slate-300">
                <tr>
                  {headers.map((h, idx) => (
                    <th key={idx} className="border-b border-slate-800 px-3 py-2 font-semibold">
                      {renderInlineMarkdown(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-800/30">
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-slate-300">
                        {renderInlineMarkdown(row[cIdx] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        nodes.push(
          <blockquote
            key={`q-${key++}`}
            className="my-2.5 border-l-2 border-indigo-500/70 bg-indigo-500/5 px-3 py-2 text-xs leading-relaxed text-slate-300"
          >
            {quoteLines.map((ql, idx) => (
              <p key={idx}>{renderInlineMarkdown(ql)}</p>
            ))}
          </blockquote>
        );
        continue;
      }

      if (/^[-*]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
          i += 1;
        }
        nodes.push(
          <ul key={`ul-${key++}`} className="my-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-300">
            {items.map((item, idx) => (
              <li key={idx}>{renderInlineMarkdown(item)}</li>
            ))}
          </ul>
        );
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i += 1;
        }
        nodes.push(
          <ol key={`ol-${key++}`} className="my-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-300">
            {items.map((item, idx) => (
              <li key={idx}>{renderInlineMarkdown(item)}</li>
            ))}
          </ol>
        );
        continue;
      }

      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s+|```|---+$|>|[-*]\s+|\d+\.\s+|\|)/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i += 1;
      }
      nodes.push(
        <p key={`p-${key++}`} className="my-2 text-xs leading-relaxed text-slate-300">
          {renderInlineMarkdown(paraLines.join(' '))}
        </p>
      );
    }

    return nodes;
  }, [content]);

  return <div className="space-y-0.5">{blocks}</div>;
}

export function PrdEditorView({
  project,
  prdDraft,
  prdDirty,
  savingPrd,
  onChangeDraft,
  onSavePrd,
}: PrdEditorViewProps) {
  const [mode, setMode] = useState<EditorMode>('split');
  const [includeAppendices, setIncludeAppendices] = useState(true);

  const previewText = useMemo(() => {
    if (!includeAppendices) return prdDraft;
    return buildFullPrdMarkdown({ ...project, prdMarkdown: prdDraft });
  }, [includeAppendices, prdDraft, project]);

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-100">{project.name} — PRD 文档</h2>
          <p className="text-xs text-slate-400">支持源码编辑、实时分屏渲染，以及预览同步写入磁盘的模块与标注附录。</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mode !== 'edit' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={includeAppendices}
                onChange={(e) => setIncludeAppendices(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500"
              />
              含分模块与标注附录
            </label>
          )}

          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-0.5">
            {(
              [
                { id: 'edit', label: '编辑', icon: Edit3 },
                { id: 'split', label: '分屏', icon: Columns2 },
                { id: 'preview', label: '预览', icon: Eye },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    mode === item.id ? 'bg-slate-800 text-slate-100 shadow-xs' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!prdDirty || savingPrd}
            onClick={onSavePrd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingPrd ? '保存中...' : prdDirty ? '保存 PRD 修改' : '已保存'}
          </button>
        </div>
      </div>

      <div className={`grid min-h-0 flex-1 gap-4 ${mode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        {mode !== 'preview' && (
          <textarea
            readOnly={savingPrd}
            value={prdDraft}
            onChange={(e) => onChangeDraft(e.target.value)}
            className="min-h-0 h-full resize-none rounded-2xl border border-slate-800 bg-slate-900 p-5 font-mono text-xs leading-relaxed text-slate-100 shadow-xs outline-none focus:border-indigo-500"
          />
        )}
        {mode !== 'edit' && (
          <div className="min-h-0 h-full overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xs">
            <MarkdownPreview content={previewText} />
          </div>
        )}
      </div>
    </div>
  );
}
