import React, { useState } from 'react';
import { Send, ShieldAlert, Reply, Terminal } from 'lucide-react';
import { AdminMessage, TelegramPost } from '../types/bot';

interface TelegramFeedPanelProps {
  posts: TelegramPost[];
  adminMessages: AdminMessage[];
  channelMode: 'test' | 'production';
  paused: boolean;
  adminTelegramId: string;
  onRunAdminCommand: (command: string, senderId?: string) => Promise<void>;
  onManualSend: (
    kind: 'target_movement' | 'yellow' | 'red' | 'all_clear' | 'custom',
    customText?: string,
    senderId?: string
  ) => Promise<void>;
}

export const TelegramFeedPanel: React.FC<TelegramFeedPanelProps> = ({
  posts,
  adminMessages,
  channelMode,
  paused,
  adminTelegramId,
  onRunAdminCommand,
  onManualSend,
}) => {
  const [tab, setTab] = useState<'channel' | 'admin' | 'menu'>('menu');
  const [cmdInput, setCmdInput] = useState('/menu');
  const [customText, setCustomText] = useState('');
  const [senderIdInput, setSenderIdInput] = useState(adminTelegramId);
  const [sending, setSending] = useState(false);

  const handleSendCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim() || sending) return;
    setSending(true);
    try {
      await onRunAdminCommand(cmdInput.trim(), senderIdInput.trim());
    } finally {
      setSending(false);
    }
  };

  const handleSendCustomText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customText.trim() || sending) return;
    setSending(true);
    try {
      await onManualSend('custom', customText.trim(), senderIdInput.trim());
      setCustomText('');
    } finally {
      setSending(false);
    }
  };

  const levelLabel = (lvl: TelegramPost['level']) => {
    switch (lvl) {
      case 'red':
        return { text: 'Червоний рівень', cls: 'text-rose-400' };
      case 'yellow':
        return { text: 'Жовтий рівень', cls: 'text-amber-400' };
      case 'target_movement':
        return { text: 'Рух цілі', cls: 'text-amber-300' };
      case 'clear':
        return { text: 'Відбій', cls: 'text-emerald-400' };
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Меню бота і стрічка Telegram
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {channelMode === 'production' ? 'Бойовий канал' : 'Тестовий канал'} · Команда /menu в Telegram
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'menu'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Меню (/menu)
          </button>
          <button
            type="button"
            onClick={() => setTab('channel')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'channel'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Канал ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('admin')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'admin'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Чат ({adminMessages.length})
          </button>
        </div>
      </div>

      {tab === 'menu' && (
        <div className="p-4 space-y-4 flex-1 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              Так само виглядає інтерактивна клавіатура в особистих повідомленнях з ботом після команди{' '}
              <span className="font-mono text-slate-200">/menu</span> або{' '}
              <span className="font-mono text-slate-200">/start</span>:
            </div>

            {/* Inline Telegram Keyboard Mirror */}
            <div className="bg-[#0b101b] border border-slate-800 rounded-xl p-3.5 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => onManualSend('target_movement', undefined, senderIdInput)}
                  className="px-3 py-2.5 text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  ✈️ Рух цілі
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => onManualSend('yellow', undefined, senderIdInput)}
                  className="px-3 py-2.5 text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 rounded-lg transition-colors whitespace-nowrap"
                >
                  🟡 Жовтий рівень
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => onManualSend('red', undefined, senderIdInput)}
                  className="px-3 py-2.5 text-xs font-medium bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-500/40 rounded-lg transition-colors whitespace-nowrap"
                >
                  🔴 Червоний рівень
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => onManualSend('all_clear', undefined, senderIdInput)}
                  className="px-3 py-2.5 text-xs font-medium bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-200 border border-emerald-500/40 rounded-lg transition-colors whitespace-nowrap"
                >
                  🟢 Відбій (reply)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    onRunAdminCommand(paused ? 'cmd:resume' : 'cmd:pause', senderIdInput)
                  }
                  className="px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  {paused ? '▶️ Відновити' : '⏸ Пауза'}
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => onRunAdminCommand('cmd:toggle_channel', senderIdInput)}
                  className="px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap truncate"
                >
                  {channelMode === 'production'
                    ? '📢 Бойовий (змінити)'
                    : '🧪 Тестовий (змінити)'}
                </button>
              </div>
            </div>

            {/* Custom text send form */}
            <form onSubmit={handleSendCustomText} className="space-y-2 pt-1">
              <label className="block text-xs font-medium text-slate-300">
                ✍️ Надіслати свій текст у канал (у Telegram: <span className="font-mono">/say текст</span>)
              </label>
              <textarea
                rows={2}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Напишіть повідомлення для каналу..."
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>ID:</span>
                  <input
                    type="text"
                    value={senderIdInput}
                    onChange={(e) => setSenderIdInput(e.target.value)}
                    aria-label="Telegram User ID"
                    className="w-28 px-2 py-1 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-200"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sending || !customText.trim()}
                  className="px-3.5 py-2 text-xs font-medium bg-slate-100 hover:bg-white text-slate-950 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Надіслати в канал
                </button>
              </div>
            </form>
          </div>

          {posts[0] && (
            <div className="pt-3 border-t border-slate-800 text-xs text-slate-400">
              Останній пост (#{posts[0].id} · {posts[0].kyivTimeStr}):{' '}
              <span className="text-slate-200">{posts[0].text.slice(0, 85)}...</span>
            </div>
          )}
        </div>
      )}

      {tab === 'channel' && (
        <div className="flex-1 overflow-y-auto max-h-[450px] divide-y divide-slate-800/70">
          {posts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Повідомлень у каналі ще немає. Скористайтеся меню або симулятором.
            </div>
          ) : (
            posts.map((post) => {
              const meta = levelLabel(post.level);
              const repliedPost = post.replyToMessageId
                ? posts.find((p) => p.id === post.replyToMessageId)
                : null;
              return (
                <div key={post.id} className="p-4 hover:bg-slate-800/30 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${meta.cls}`}>{meta.text}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">#{post.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.channelMode === 'production' ? 'Бойовий' : 'Тест'}</span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-400">
                      {post.kyivTimeStr} Kyiv · {post.latencyMs} мс
                    </div>
                  </div>

                  {post.replyToMessageId && (
                    <div className="mb-2 px-3 py-1.5 rounded bg-slate-950/90 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                      <Reply className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        Відповідь на #{post.replyToMessageId}
                        {repliedPost ? `: ${repliedPost.text.slice(0, 60)}...` : ''}
                      </span>
                    </div>
                  )}

                  <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                    {post.text}
                  </p>
                  <p className="text-xs text-slate-500 mt-2">{post.reason}</p>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'admin' && (
        <div className="flex-1 flex flex-col max-h-[450px]">
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {adminMessages.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Надішліть /menu або команду нижче, щоб відкрити меню адмін-бота.
              </div>
            ) : (
              adminMessages.map((msg) => (
                <div key={msg.id} className="p-3.5 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span className="font-medium text-slate-300">
                      {msg.direction === 'admin_to_bot' ? 'Адмін → Бот' : 'Бот → Адмін'}
                      {!msg.authorized && (
                        <span className="text-rose-400 ml-2 inline-flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> Неавторизований ID
                        </span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums">{msg.kyivTimeStr} Kyiv</span>
                  </div>
                  <p className="text-slate-200 whitespace-pre-wrap leading-relaxed text-xs sm:text-sm">
                    {msg.text}
                  </p>
                  {msg.hasInlineMenu && (
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRunAdminCommand('send:target_movement', senderIdInput)}
                        className="px-2 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-200"
                      >
                        ✈️ Рух цілі
                      </button>
                      <button
                        type="button"
                        onClick={() => onRunAdminCommand('send:yellow', senderIdInput)}
                        className="px-2 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-200"
                      >
                        🟡 Жовтий рівень
                      </button>
                      <button
                        type="button"
                        onClick={() => onRunAdminCommand('send:red', senderIdInput)}
                        className="px-2 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-200"
                      >
                        🔴 Червоний рівень
                      </button>
                      <button
                        type="button"
                        onClick={() => onRunAdminCommand('send:all_clear', senderIdInput)}
                        className="px-2 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-200"
                      >
                        🟢 Відбій
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendCommand} className="p-3.5 border-t border-slate-800 bg-slate-950/60 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {['/menu', '/pause', '/resume', '/schedule', '/latency'].map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onRunAdminCommand(cmd, senderIdInput)}
                  className="px-2.5 py-1 text-xs font-mono bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {cmd}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-[140px]">
                <Terminal className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder="/menu, /say текст, /pause..."
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
                />
              </div>
              <input
                type="text"
                value={senderIdInput}
                onChange={(e) => setSenderIdInput(e.target.value)}
                title="Telegram User ID відправника"
                aria-label="Telegram User ID відправника"
                className="w-24 px-2 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-300 focus:outline-none focus:border-slate-500"
              />
              <button
                type="submit"
                disabled={sending}
                className="px-3.5 py-2 text-xs font-medium bg-slate-100 text-slate-950 hover:bg-white rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                OK
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
