import React, { useEffect, useState } from 'react';
import { Save, Check } from 'lucide-react';
import { BotConfig, BotMessages } from '../types/bot';

interface ConfigAndMessagesViewProps {
  config: BotConfig;
  messages: BotMessages;
  onSaveConfig: (cfg: BotConfig) => Promise<void>;
  onSaveMessages: (msg: BotMessages) => Promise<void>;
}

const WEEKDAYS = [
  { id: 1, label: 'Пн' },
  { id: 2, label: 'Вт' },
  { id: 3, label: 'Ср' },
  { id: 4, label: 'Чт' },
  { id: 5, label: 'Пт' },
  { id: 6, label: 'Сб' },
  { id: 7, label: 'Нд' },
];

export const ConfigAndMessagesView: React.FC<ConfigAndMessagesViewProps> = ({
  config,
  messages,
  onSaveConfig,
  onSaveMessages,
}) => {
  const [draftConfig, setDraftConfig] = useState<BotConfig>(config);
  const [draftMessages, setDraftMessages] = useState<BotMessages>(messages);
  const [savedNotice, setSavedNotice] = useState<'config' | 'messages' | null>(null);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    setDraftMessages(messages);
  }, [messages]);

  const handleSaveMessages = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveMessages(draftMessages);
    setSavedNotice('messages');
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveConfig(draftConfig);
    setSavedNotice('config');
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const toggleDay = (dayId: number) => {
    const exists = draftConfig.activeDays.includes(dayId);
    const next = exists
      ? draftConfig.activeDays.filter((d) => d !== dayId)
      : [...draftConfig.activeDays, dayId].sort((a, b) => a - b);
    setDraftConfig({ ...draftConfig, activeDays: next });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
      {/* Left: messages.py Ukrainian templates */}
      <form
        onSubmit={handleSaveMessages}
        className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Шаблони повідомлень (messages.py)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Тексти українською змінюються без правки основної логіки бота
            </p>
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-medium bg-slate-100 hover:bg-white text-slate-950 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {savedNotice === 'messages' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Збережено
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                Зберегти шаблони
              </>
            )}
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              1. Рух цілі (ранній сигнал із міткою #попередня_інформація)
            </label>
            <textarea
              rows={2}
              value={draftMessages.targetMovement}
              onChange={(e) =>
                setDraftMessages({ ...draftMessages, targetMovement: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-amber-300 mb-1.5">
              2. Жовтий рівень (про вчителя та укриття)
            </label>
            <textarea
              rows={3}
              value={draftMessages.yellowAlert}
              onChange={(e) =>
                setDraftMessages({ ...draftMessages, yellowAlert: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-rose-300 mb-1.5">
              3. Червоний рівень (укриття школи)
            </label>
            <textarea
              rows={3}
              value={draftMessages.redAlert}
              onChange={(e) =>
                setDraftMessages({ ...draftMessages, redAlert: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-emerald-300 mb-1.5">
              4. Відбій (відправляється reply на останню тривогу)
            </label>
            <textarea
              rows={2}
              value={draftMessages.allClear}
              onChange={(e) =>
                setDraftMessages({ ...draftMessages, allClear: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
            />
          </div>
        </div>
      </form>

      {/* Right: Minimal CONFIG */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Параметри CONFIG (config.py)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Основний чат (CHANNEL_ID) та розклад Europe/Kyiv
            </p>
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-medium bg-slate-100 hover:bg-white text-slate-950 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {savedNotice === 'config' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Збережено
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                Зберегти CONFIG
              </>
            )}
          </button>
        </div>

        {/* Fixed Source Info */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3.5 space-y-1">
          <div className="text-xs font-medium text-slate-200">
            Джерело тривог: <span className="font-mono text-sky-300">https://t.me/UkraineAlarmSignal</span>
          </div>
          <div className="text-xs text-slate-400">
            Фільтр за замовчуванням: Бучанський район, Ірпінь, Буча, Гостомель. Тестовий канал і зайві джерела вимкнено.
          </div>
        </div>

        {/* Main Chat ID & Timings */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Канал (посилання або @username)</label>
            <input
              type="text"
              value={draftConfig.channelId}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, channelId: e.target.value })
              }
              placeholder="https://t.me/air_aleart_12school"
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Опитування (с)</label>
            <input
              type="number"
              step="0.5"
              min="1"
              max="10"
              value={draftConfig.pollIntervalSec}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, pollIntervalSec: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Алерт простою (с)</label>
            <input
              type="number"
              min="10"
              max="120"
              value={draftConfig.sourceTimeoutAlertSec}
              onChange={(e) =>
                setDraftConfig({
                  ...draftConfig,
                  sourceTimeoutAlertSec: Number(e.target.value),
                })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
        </div>

        {/* Schedule */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Старт (Europe/Kyiv)</label>
            <input
              type="time"
              value={draftConfig.scheduleStart}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, scheduleStart: e.target.value })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Кінець (Europe/Kyiv)</label>
            <input
              type="time"
              value={draftConfig.scheduleEnd}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, scheduleEnd: e.target.value })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
        </div>

        {/* Active weekdays */}
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Дні роботи чату</label>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((day) => {
              const active = draftConfig.activeDays.includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                    active
                      ? 'bg-slate-100 text-slate-950 border-slate-100'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </div>
  );
};
