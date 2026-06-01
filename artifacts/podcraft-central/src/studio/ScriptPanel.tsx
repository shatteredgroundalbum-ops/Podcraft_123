import React, { useEffect, useState, useRef } from 'react';
import {
  FileTextIcon, DownloadIcon, SparklesIcon, RotateCcwIcon, RotateCwIcon,
  ChevronDownIcon, CheckIcon, Trash2Icon, ClockIcon,
} from 'lucide-react';

const DEFAULT_SCRIPT = `Episode 12: Independent Voices

Welcome to PodCraft Central, the show where we talk about the art,
the business, and the impact of independent creators.

Today we're joined by Jordan Blake, a musician and podcaster
who's built a community of thousands by staying true to their voice.

We'll talk about the creative journey, the challenges of going independent,
and how authenticity creates the strongest connection with an audience.

Let's dive in.`;

interface Version {
  id: string;
  name: string;
  content: string;
  timestamp: number;
}

interface ScriptPanelProps {
  height: number;
}

export function ScriptPanel({ height }: ScriptPanelProps) {
  const [content, setContent] = useState(
    () => localStorage.getItem('podcraft_script') || DEFAULT_SCRIPT
  );
  const [history, setHistory]           = useState<string[]>([content]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [lastSaved, setLastSaved]       = useState('just now');
  const [versions, setVersions]         = useState<Version[]>(() => {
    const stored = localStorage.getItem('podcraft_versions');
    return stored ? JSON.parse(stored) : [];
  });
  const [versionsOpen, setVersionsOpen] = useState(false);

  const textareaRef  = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const versionsRef  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (versionsRef.current && !versionsRef.current.contains(e.target as Node)) {
        setVersionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const saveInterval = setInterval(() => {
      localStorage.setItem('podcraft_script', content);
      setLastSaved('just now');
    }, 5000);
    const timeInterval = setInterval(() => {
      setLastSaved((prev) => {
        if (prev === 'just now') return '1m ago';
        if (prev.endsWith('m ago')) {
          const mins = parseInt(prev) + 1;
          return `${mins}m ago`;
        }
        return prev;
      });
    }, 60000);
    return () => { clearInterval(saveInterval); clearInterval(timeInterval); };
  }, [content]);

  useEffect(() => {
    localStorage.setItem('podcraft_versions', JSON.stringify(versions));
  }, [versions]);

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    setContent(newContent);
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newContent);
    if (newHistory.length > 50) newHistory.shift();
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      setHistoryIndex(historyIndex - 1);
      setContent(history[historyIndex - 1]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(historyIndex + 1);
      setContent(history[historyIndex + 1]);
    }
  };

  const handleNew = () => {
    if (window.confirm('Clear current script?')) {
      setContent('');
      setHistory(['']);
      setHistoryIndex(0);
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setContent(text);
      setHistory([...history.slice(0, historyIndex + 1), text]);
      setHistoryIndex(historyIndex + 1);
    };
    reader.readAsText(file);
  };

  const handleAIWrite = () => {
    const template = `\n\n[Outline]\n1. Introduction\n2. Main Topic\n3. Guest Interview\n4. Conclusion & Outro`;
    const newContent = content + template;
    setContent(newContent);
    setHistory([...history.slice(0, historyIndex + 1), newContent]);
    setHistoryIndex(historyIndex + 1);
  };

  const saveVersion = () => {
    const name = window.prompt('Version name:', `Version ${versions.length + 1}`);
    if (!name) return;
    const newVersion: Version = {
      id: Math.random().toString(36).substr(2, 9),
      name,
      content,
      timestamp: Date.now(),
    };
    setVersions([newVersion, ...versions]);
  };

  const restoreVersion = (v: Version) => {
    if (window.confirm(`Restore "${v.name}"? Current script will be replaced.`)) {
      setContent(v.content);
      setHistory([...history, v.content]);
      setHistoryIndex(history.length);
      setVersionsOpen(false);
    }
  };

  const deleteVersion = (id: string) => {
    setVersions(versions.filter((v) => v.id !== id));
  };

  const handleExport = () => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'script.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const lines = content.split('\n');
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;
  const chars = content.length;

  return (
    <div
      className="bg-white rounded-xl border border-gray-200 flex flex-col flex-shrink-0 shadow-sm overflow-hidden"
      style={{ height }}
    >
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 flex-shrink-0 gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <FileTextIcon className="w-4 h-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900 text-sm">Script</h2>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={handleNew}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-md border border-gray-200"
          >
            <FileTextIcon className="w-3.5 h-3.5" /> New
          </button>

          <input type="file" accept=".txt,.md" className="hidden" ref={fileInputRef} onChange={handleImport} />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-md border border-gray-200"
          >
            <DownloadIcon className="w-3.5 h-3.5 rotate-180" /> Import
          </button>

          <button
            onClick={handleExport}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-md border border-gray-200"
          >
            <DownloadIcon className="w-3.5 h-3.5" /> Export
          </button>

          <button
            onClick={handleAIWrite}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-md shadow-sm"
          >
            <SparklesIcon className="w-3.5 h-3.5" /> AI Write
          </button>

          <div className="w-px h-5 bg-gray-200 mx-0.5" />

          <button
            onClick={handleUndo}
            disabled={historyIndex === 0}
            className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-md disabled:opacity-40"
            title="Undo"
          >
            <RotateCcwIcon className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleRedo}
            disabled={historyIndex === history.length - 1}
            className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-md disabled:opacity-40"
            title="Redo"
          >
            <RotateCwIcon className="w-3.5 h-3.5" />
          </button>

          <div className="relative" ref={versionsRef}>
            <button
              onClick={() => setVersionsOpen(!versionsOpen)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-md border border-gray-200"
            >
              <ClockIcon className="w-3.5 h-3.5" /> Versions <ChevronDownIcon className="w-3 h-3" />
            </button>
            {versionsOpen && (
              <div className="absolute right-0 top-full mt-1 w-72 bg-white border border-gray-200 rounded-lg shadow-xl py-2 z-50">
                <button
                  onClick={saveVersion}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-violet-600 hover:bg-violet-50 flex items-center gap-2 border-b border-gray-100"
                >
                  <SparklesIcon className="w-3.5 h-3.5" /> Save current as version
                </button>
                <div className="max-h-60 overflow-y-auto">
                  {versions.length === 0 ? (
                    <div className="px-4 py-5 text-xs text-gray-400 text-center">No saved versions yet</div>
                  ) : (
                    versions.map((v) => (
                      <div key={v.id} className="group px-3 py-2 hover:bg-gray-50 flex items-start justify-between gap-2">
                        <button onClick={() => restoreVersion(v)} className="flex-1 text-left">
                          <div className="text-xs font-medium text-gray-900 truncate">{v.name}</div>
                          <div className="text-[10px] text-gray-400">{new Date(v.timestamp).toLocaleString()}</div>
                        </button>
                        <button
                          onClick={() => deleteVersion(v.id)}
                          className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 p-1"
                        >
                          <Trash2Icon className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className="w-10 flex-shrink-0 bg-gray-50 border-r border-gray-100 py-4 flex flex-col items-end pr-2 text-xs text-gray-400 font-mono select-none overflow-hidden">
          {lines.map((_, i) => (
            <div key={i} className="leading-6 h-6">{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          value={content}
          onChange={handleContentChange}
          className="flex-1 p-4 resize-none focus:outline-none font-mono text-sm text-gray-800 leading-6 whitespace-pre overflow-auto"
          spellCheck={false}
        />
      </div>

      {/* Footer */}
      <div className="px-4 py-1.5 border-t border-gray-100 flex items-center justify-between text-[10px] text-gray-400 bg-gray-50 flex-shrink-0">
        <div className="flex gap-4">
          <span>Words: {words}</span>
          <span>Characters: {chars}</span>
        </div>
        <div className="flex items-center gap-1">
          <span>Saved {lastSaved}</span>
          <CheckIcon className="w-3 h-3 text-green-500" />
        </div>
      </div>
    </div>
  );
}
