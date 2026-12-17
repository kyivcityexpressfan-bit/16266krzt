import React, { useEffect, useState } from 'react';
import { Save, Plus, Trash2, Check } from 'lucide-react';
import { BotConfig, BotMessages, MonitoringChannel } from '../types/bot';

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
  const [newHandle, setNewHandle] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState(6);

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

  const addChannel = () => {
    if (!newHandle.trim()) return;
    const handle = newHandle.trim().startsWith('@') ? newHandle.trim() : `@${newHandle.trim()}`;
    const ch: MonitoringChannel = {
      id: `ch_${Date.now()}`,
      handle,
      title: newTitle.trim() || handle,
      priority: newPriority,
      enabled: true,
    };
    setDraftConfig({
      ...draftConfig,
      monitoringChannels: [...draftConfig.monitoringChannels, ch],
    });
    setNewHandle('');
    setNewTitle('');
  };

  const removeChannel = (id: string) => {
    setDraftConfig({
      ...draftConfig,
      monitoringChannels: draftConfig.monitoringChannels.filter((c) => c.id !== id),
    });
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

      {/* Right: CONFIG rules & monitoring channels */}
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
              Джерела, графік Europe/Kyiv, відстані рівнів та пріоритети каналів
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

        {/* Polling & Schedule */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Опитування API (с)</label>
            <input
              type="number"
              step="0.5"
              min="1"
              max="5"
              value={draftConfig.pollIntervalSec}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, pollIntervalSec: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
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
          <label className="block text-xs text-slate-400 mb-1.5">Дні роботи каналу</label>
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

        {/* Thresholds */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Мін. джерел</label>
            <input
              type="number"
              min="2"
              max="5"
              value={draftConfig.minConfirmSources}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, minConfirmSources: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Пауза цілі (хв)</label>
            <input
              type="number"
              min="1"
              max="30"
              value={draftConfig.targetCooldownMin}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, targetCooldownMin: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Жовтий (км)</label>
            <input
              type="number"
              min="10"
              max="200"
              value={draftConfig.yellowDistanceKm}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, yellowDistanceKm: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Червоний (км)</label>
            <input
              type="number"
              min="5"
              max="100"
              value={draftConfig.redDistanceKm}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, redDistanceKm: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
          </div>
        </div>

        {/* Channel Mode & Primary Source */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Режим каналу</label>
            <select
              value={draftConfig.channelMode}
              onChange={(e) =>
                setDraftConfig({
                  ...draftConfig,
                  channelMode: e.target.value as 'test' | 'production',
                })
              }
              className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            >
              <option value="test">Тестовий канал</option>
              <option value="production">Бойовий канал</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Основне джерело</label>
            <select
              value={draftConfig.primarySource}
              onChange={(e) =>
                setDraftConfig({
                  ...draftConfig,
                  primarySource: e.target.value as BotConfig['primarySource'],
                })
              }
              className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            >
              <option value="etryvoga">ТГК єТривога (Бучанський р-н)</option>
              <option value="alerts.in.ua">alerts.in.ua</option>
              <option value="ukrainealarm.com">ukrainealarm.com</option>
            </select>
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

        {/* Monitoring Channels Table */}
        <div className="pt-2 border-t border-slate-800 space-y-2.5">
          <div className="text-xs font-medium text-slate-300">
            Джерела Telethon (окремий акаунт-читач) та пріоритет
          </div>
          <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg overflow-hidden">
            {draftConfig.monitoringChannels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-950/70 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-slate-200">{ch.handle}</span>
                  <span className="text-slate-400 truncate">{ch.title}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-slate-300">
                    Пріор. {ch.priority}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeChannel(ch.id)}
                    aria-label={`Видалити ${ch.handle}`}
                    className="text-slate-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newHandle}
              onChange={(e) => setNewHandle(e.target.value)}
              placeholder="@channel"
              className="w-32 px-2.5 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Назва джерела"
              className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
            <input
              type="number"
              min={1}
              max={10}
              value={newPriority}
              onChange={(e) => setNewPriority(Number(e.target.value))}
              className="w-16 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
            />
            <button
              type="button"
              onClick={addChannel}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg border border-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Додати
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
