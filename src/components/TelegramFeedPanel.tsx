import React, { useState } from 'react';
import { Send, ShieldAlert, Reply, Terminal } from 'lucide-react';
import { AdminMessage, TelegramPost } from '../types/bot';

interface TelegramFeedPanelProps {
  posts: TelegramPost[];
  adminMessages: AdminMessage[];
  channelMode: 'test' | 'production';
  adminTelegramId: string;
  onRunAdminCommand: (command: string, senderId?: string) => Promise<void>;
}

export const TelegramFeedPanel: React.FC<TelegramFeedPanelProps> = ({
  posts,
  adminMessages,
  channelMode,
  adminTelegramId,
  onRunAdminCommand,
}) => {
  const [tab, setTab] = useState<'channel' | 'admin'>('channel');
  const [cmdInput, setCmdInput] = useState('/latency');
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
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Стрічка Telegram
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {channelMode === 'production' ? 'Бойовий канал' : 'Тестовий канал'} · ID перевірка адміна
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('channel')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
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
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'admin'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Адмін-бот ({adminMessages.length})
          </button>
        </div>
      </div>

      {tab === 'channel' ? (
        <div className="flex-1 overflow-y-auto max-h-[450px] divide-y divide-slate-800/70">
          {posts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Повідомлень у каналі ще немає. Запустіть сигнал у симуляторі або активуйте тривогу.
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
      ) : (
        <div className="flex-1 flex flex-col max-h-[450px]">
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {adminMessages.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Історія особистих повідомлень адміністратору порожня. Спробуйте команду /latency або збій джерела &gt; 30с.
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
                  <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendCommand} className="p-3.5 border-t border-slate-800 bg-slate-950/60 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {['/pause', '/resume', '/schedule', '/latency', '/status'].map((cmd) => (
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
                  placeholder="Команда (/pause, /latency...)"
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-slate-500"
                />
              </div>
              <input
                type="text"
                value={senderIdInput}
                onChange={(e) => setSenderIdInput(e.target.value)}
                title="Telegram User ID відправника"
                aria-label="Telegram User ID відправника"
                className="w-28 px-2.5 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-300 focus:outline-none focus:border-slate-500"
              />
              <button
                type="submit"
                disabled={sending}
                className="px-3.5 py-2 text-xs font-medium bg-slate-100 text-slate-950 hover:bg-white rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Надіслати
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
