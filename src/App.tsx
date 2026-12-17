import React, { useEffect, useState, useCallback } from 'react';
import {
  Pause,
  Play,
  Sliders,
  Code2,
  Activity,
  Server,
} from 'lucide-react';
import { BotConfig, BotMessages, BotRuntimeState } from './types/bot';
import { TelegramFeedPanel } from './components/TelegramFeedPanel';
import { ScenarioSimulator } from './components/ScenarioSimulator';
import { ConfigAndMessagesView } from './components/ConfigAndMessagesView';
import { PythonCodebaseView } from './components/PythonCodebaseView';

type NavTab = 'overview' | 'config' | 'code';

export default function App() {
  const [state, setState] = useState<BotRuntimeState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let es: EventSource | null = null;
    let active = true;

    fetch('/api/state')
      .then((r) => r.json())
      .then((data: BotRuntimeState) => {
        if (active) setState(data);
      })
      .catch(() => {
        if (active) setError('Не вдалося підключитися до сервера стану.');
      });

    try {
      es = new EventSource('/api/stream');
      es.onmessage = (evt) => {
        if (!active) return;
        const next = JSON.parse(evt.data) as BotRuntimeState;
        setState(next);
        setError(null);
      };
      es.onerror = () => {
        // SSE auto-reconnects
      };
    } catch {
      // Fallback handled by initial fetch
    }

    return () => {
      active = false;
      es?.close();
    };
  }, []);

  const postJson = useCallback(async (url: string, body?: unknown) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (data && data.state) {
      setState(data.state);
    } else if (data && data.config) {
      setState(data);
    }
  }, []);

  const handleTogglePause = async () => {
    if (!state) return;
    await postJson('/api/admin/command', {
      command: state.paused ? '/resume' : '/pause',
      senderId: state.config.adminTelegramId,
    });
  };

  if (error && !state) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-6 text-center space-y-3">
          <h1 className="text-base font-semibold">Помилка підключення</h1>
          <p className="text-sm text-slate-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-400 flex items-center justify-center text-sm">
        Завантаження панелі керування...
      </div>
    );
  }

  const levelDisplay = (() => {
    switch (state.currentLevel) {
      case 'red':
        return { label: 'Червоний рівень', color: 'text-rose-400' };
      case 'yellow':
        return { label: 'Жовтий рівень', color: 'text-amber-400' };
      case 'target_movement':
        return { label: 'Рух цілі', color: 'text-amber-300' };
      default:
        return { label: 'Відбій (спокійно)', color: 'text-emerald-400' };
    }
  })();

  const lastMessageFormatted = state.lastMessageAtIso
    ? new Intl.DateTimeFormat('uk-UA', {
        timeZone: 'Europe/Kyiv',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(state.lastMessageAtIso))
    : 'Ще не було';

  const activeSourceLabel =
    state.sources.primary.status === 'online'
      ? state.config.primarySource
      : `${state.config.backupSource} (резерв)`;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-800 bg-[#0b101b] sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            Ірпінь · Бот тривог
          </span>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="flex items-center gap-1 sm:gap-6 overflow-x-auto">
            {[
              { id: 'overview', label: 'Пульт і тестування', icon: Activity },
              { id: 'config', label: 'CONFIG і шаблони', icon: Sliders },
              { id: 'code', label: 'Код 24/7 (Python)', icon: Code2 },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as NavTab)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-slate-100 border-rose-500'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 hidden sm:inline" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleTogglePause}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                state.paused
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-100 hover:bg-white text-slate-950'
              }`}
            >
              {state.paused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Відновити (/resume)</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Пауза (/pause)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Admin Panel Status Strip */}
        <section
          aria-label="Статус бота в панелі адміністратора"
          className="grid grid-cols-2 md:grid-cols-5 border border-slate-800 rounded-xl bg-slate-900/70 divide-y md:divide-y-0 md:divide-x divide-slate-800"
        >
          <div className="p-4">
            <div className="text-xs text-slate-400">Поточний стан бота</div>
            <div className={`text-sm font-semibold mt-1 ${levelDisplay.color}`}>
              {levelDisplay.label}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {state.paused
                ? 'На паузі (/pause)'
                : state.manualOverrideActive
                ? 'Ручний режим (/resume)'
                : state.canPublishToChannel
                ? 'Публікація активна'
                : 'Тихий збір даних'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-400">Останнє повідомлення</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-100 mt-1">
              {lastMessageFormatted}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              Надіслано: {state.totalPublished} · Пригнічено: {state.totalSuppressed}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-400">Графік Europe/Kyiv</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-100 mt-1">
              {state.effectiveKyivTime} ({state.withinSchedule ? '07:00–17:00' : 'Поза вікном'})
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {state.carryoverPendingAllClear
                ? 'Очікується перехідний відбій'
                : 'Пн–Пт автоматично'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-400">Затримка (/latency)</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-100 mt-1">
              {state.lastEventLatencyMs ?? 0} мс
            </div>
            <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              Середня: {state.avgLatencyMs} мс · 0 запитів БД у циклі
            </div>
          </div>

          <div className="p-4 col-span-2 md:col-span-1">
            <div className="text-xs text-slate-400">Автономний режим 24/7</div>
            <div className="text-sm font-semibold text-slate-100 mt-1 truncate">
              {state.autonomousMode === 'live_env'
                ? 'Серверний воркер активний'
                : activeSourceLabel}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {state.autonomousMode === 'live_env'
                ? 'Працює на сервері без браузера'
                : 'Деплой 24/7 у вкладці Код'}
            </div>
          </div>
        </section>

        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Autonomous 24/7 notice banner */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Server className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-300 leading-relaxed">
                  {state.autonomousMode === 'live_env' ? (
                    <span>
                      <strong className="text-slate-100">Серверний воркер 24/7 запущено:</strong>{' '}
                      токен бота і джерела тривог активні у змінних середовища. Опитування API кожні{' '}
                      <span className="font-mono">{state.config.pollIntervalSec}с</span> та команди{' '}
                      <span className="font-mono">/pause /resume /latency</span> працюють на сервері навіть після виходу з акаунту.
                    </span>
                  ) : (
                    <span>
                      <strong className="text-slate-100">Для роботи 24/7 без входу в акаунт:</strong>{' '}
                      перейдіть у вкладку <strong className="text-slate-100">Код 24/7 (Python)</strong>, завантажте готовий архів і запустіть на постійному сервері (Railway, Fly.io або VPS із <span className="font-mono">systemd</span>) — або додайте <span className="font-mono">BOT_TOKEN</span> та <span className="font-mono">ALERTS_IN_UA_TOKEN</span> у змінні середовища сервера.
                    </span>
                  )}
                </div>
              </div>
              {state.autonomousMode !== 'live_env' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className="px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Відкрити 24/7 деплой
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7">
                <ScenarioSimulator
                  state={state}
                  onTelethonSignal={(payload) =>
                    postJson('/api/simulate/telethon-signal', payload)
                  }
                  onOfficialAlert={(active, forceRed) =>
                    postJson('/api/simulate/official-alert', { active, forceRed })
                  }
                  onClockChange={(time, weekday) =>
                    postJson('/api/simulate/clock', { time, weekday })
                  }
                  onOutage={(action) => postJson('/api/simulate/outage', { action })}
                  onRateLimit={(retryAfterSec) =>
                    postJson('/api/simulate/rate-limit', { retryAfterSec })
                  }
                  onReset={() => postJson('/api/reset')}
                />
              </div>
              <div className="xl:col-span-5">
                <TelegramFeedPanel
                  posts={state.channelPosts}
                  adminMessages={state.adminMessages}
                  channelMode={state.config.channelMode}
                  paused={state.paused}
                  adminTelegramId={state.config.adminTelegramId}
                  onRunAdminCommand={(command, senderId) =>
                    postJson('/api/admin/command', { command, senderId })
                  }
                  onManualSend={(kind, customText, senderId) =>
                    postJson('/api/admin/manual-send', { kind, customText, senderId })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'config' && (
          <ConfigAndMessagesView
            config={state.config}
            messages={state.messages}
            onSaveConfig={(cfg: BotConfig) => postJson('/api/config', cfg)}
            onSaveMessages={(msg: BotMessages) => postJson('/api/messages', msg)}
          />
        )}

        {activeTab === 'code' && (
          <PythonCodebaseView config={state.config} messages={state.messages} />
        )}
      </main>
    </div>
  );
}
