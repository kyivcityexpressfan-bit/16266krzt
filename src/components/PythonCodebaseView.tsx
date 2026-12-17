import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Copy, Check, Download, FileCode2, Server } from 'lucide-react';
import { BotConfig, BotMessages } from '../types/bot';
import { generatePythonProjectFiles } from '../lib/pythonBotGenerator';

interface PythonCodebaseViewProps {
  config: BotConfig;
  messages: BotMessages;
}

export const PythonCodebaseView: React.FC<PythonCodebaseViewProps> = ({
  config,
  messages,
}) => {
  const files = useMemo(
    () => generatePythonProjectFiles(config, messages),
    [config, messages]
  );
  const [selectedPath, setSelectedPath] = useState(files[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSingleFile = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'file.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'irpin-alert-bot-24x7.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 24/7 Standalone Deployment Guide */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-3xl">
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Server className="w-4 h-4 text-emerald-400" />
            Автономна робота 24/7 — готові файли у корені репозиторію
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Усі файли (<span className="font-mono text-slate-300">bot.py</span>,{' '}
            <span className="font-mono text-slate-300">alerts_client.py</span>,{' '}
            <span className="font-mono text-slate-300">railway.json</span>,{' '}
            <span className="font-mono text-slate-300">Dockerfile.bot</span>) уже лежать у корені для пушу в GitHub і автодеплою на Railway. У Railway потрібні лише дві змінні: <span className="font-mono text-slate-300">BOT_TOKEN</span> і <span className="font-mono text-slate-300">CHANNEL_ID</span> (джерело <span className="font-mono text-slate-300">t.me/UkraineAlarmSignal</span>).
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloading}
          className="px-4 py-2.5 text-xs font-medium bg-slate-100 hover:bg-white text-slate-950 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          {downloading ? 'Пакування...' : 'Завантажити 24/7 проєкт (.zip)'}
        </button>
      </div>

      {/* File Explorer */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-950/50 p-2 space-y-0.5">
            {files.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-9 flex flex-col bg-[#080c14]">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-slate-800/80 bg-slate-900/40">
              <div className="min-w-0">
                <div className="text-xs font-mono text-slate-200">{activeFile.path}</div>
                <div className="text-xs text-slate-400 truncate mt-0.5">
                  {activeFile.description}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadSingleFile}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Скачати файл
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Скопійовано
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Копіювати
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre className="p-5 text-xs font-mono text-slate-200 overflow-auto max-h-[560px] leading-relaxed">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
