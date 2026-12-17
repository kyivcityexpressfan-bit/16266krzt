import React, { useState } from 'react';
import {
  Clock,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { AlertLevel, BotRuntimeState } from '../types/bot';

interface ScenarioSimulatorProps {
  state: BotRuntimeState;
  onOfficialAlert: (level: AlertLevel) => Promise<void>;
  onClockChange: (time: string | null, weekday?: number) => Promise<void>;
  onOutage: (action: 'down_35s' | 'restore') => Promise<void>;
  onRateLimit: (retryAfterSec: number) => Promise<void>;
  onReset: () => Promise<void>;
}

export const ScenarioSimulator: React.FC<ScenarioSimulatorProps> = ({
  state,
  onOfficialAlert,
  onClockChange,
  onOutage,
  onRateLimit,
  onReset,
}) => {
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 2 Core Scenario Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. UkraineAlarmSignal Bucha Raion Simulation */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                Сигнали UkraineAlarmSignal
              </h3>
              <span className="text-xs font-mono text-slate-400">
                {state.officialApiAlertActive ? 'АКТИВНА' : 'НЕМАЄ'}
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Бот зчитує <span className="font-mono text-slate-300">t.me/UkraineAlarmSignal</span> по Бучанському району / Ірпеню. Перевіряє зміну рівнів, захист від дублів та відбій відповіддю (reply).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onOfficialAlert('target_movement'))}
              className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              ✈️ Рух цілі (БПЛА)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onOfficialAlert('yellow'))}
              className="px-3 py-2 text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 rounded-lg transition-colors whitespace-nowrap"
            >
              🟡 Жовтий рівень
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onOfficialAlert('red'))}
              className="px-3 py-2 text-xs font-medium bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-500/40 rounded-lg transition-colors whitespace-nowrap"
            >
              🔴 Червоний рівень
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onOfficialAlert('clear'))}
              className="px-3 py-2 text-xs font-medium bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-200 border border-emerald-500/40 rounded-lg transition-colors whitespace-nowrap"
            >
              🟢 Відбій (Reply)
            </button>
          </div>
        </div>

        {/* 2. Kyiv Schedule (07:00-17:00) & Reliability */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-400" />
                Графік Europe/Kyiv & Збої
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                {state.effectiveKyivTime} ({state.withinSchedule ? 'Активно' : 'Тиша'})
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed mb-3">
              Перевірка правила 17:00 (перехідний відбій), 07:00 (один актуальний статус без нічної пачки), збою джерела &gt; 30с та 429 retry_after.
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '06:55 Ніч', time: '06:55', wd: 3 },
                { label: '07:00 Старт', time: '07:00', wd: 3 },
                { label: '12:30 День', time: '12:30', wd: 3 },
                { label: '16:58 Кінець', time: '16:58', wd: 3 },
                { label: '17:05 Тиша', time: '17:05', wd: 3 },
                { label: 'Субота', time: '11:00', wd: 6 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => onClockChange(preset.time, preset.wd))}
                  className={`px-2 py-1.5 text-xs font-mono rounded border transition-colors whitespace-nowrap ${
                    state.simulatedKyivTime === preset.time &&
                    state.simulatedKyivWeekday === preset.wd
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onOutage('down_35s'))}
              className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Збій джерела 35с
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onOutage('restore'))}
              className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Відновити джерело
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onRateLimit(3))}
              className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Тест TG 429 (3с)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onReset())}
              className="px-3 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Скинути стенд
            </button>
          </div>
        </div>
      </div>

      {/* Audit & Latency History Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Журнал рішень рушія та безпеки
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Блокувань ППО/приліт: {state.opsecBlockedCount} · Пригнічено повторів/тиші: {state.totalSuppressed}
          </span>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/60">
          {state.auditLogs.map((log) => (
            <div
              key={log.id}
              className="px-5 py-2.5 flex items-baseline justify-between gap-4 text-xs hover:bg-slate-800/20"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  {log.kyivTimeStr}
                </span>
                <span className="font-mono text-slate-400 uppercase shrink-0 w-16">
                  {log.category}
                </span>
                <span className="text-slate-200">{log.message}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
