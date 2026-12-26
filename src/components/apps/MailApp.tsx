import React from 'react';
import { Inbox, PenSquare, Send, FileText } from 'lucide-react';
import { EmailMessage } from '../../types/skydive';

interface MailAppProps {
  emails: EmailMessage[];
  activeEmailId: string;
  folder: 'inbox' | 'sent';
  composeOpen: boolean;
  composeDraft: { to: string; subject: string; body: string };
  onFolderChange: (folder: 'inbox' | 'sent') => void;
  onSelectEmail: (id: string) => void;
  onToggleCompose: (open: boolean) => void;
  onUpdateDraft: (patch: Partial<{ to: string; subject: string; body: string }>) => void;
  onSendDraft: () => void;
}

export const MailApp: React.FC<MailAppProps> = ({
  emails,
  activeEmailId,
  folder,
  composeOpen,
  composeDraft,
  onFolderChange,
  onSelectEmail,
  onToggleCompose,
  onUpdateDraft,
  onSendDraft,
}) => {
  const visibleEmails = emails.filter((e) => e.folder === folder);
  const activeEmail = emails.find((e) => e.id === activeEmailId) || visibleEmails[0];

  return (
    <div className="flex flex-col h-full bg-white text-[13px]">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200/80 bg-slate-50/50 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-skydive-id="mail-folder-inbox"
            onClick={() => {
              onFolderChange('inbox');
              onToggleCompose(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              folder === 'inbox' && !composeOpen
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            Inbox
          </button>
          <button
            type="button"
            data-skydive-id="mail-folder-sent"
            onClick={() => {
              onFolderChange('sent');
              onToggleCompose(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              folder === 'sent' && !composeOpen
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Sent
          </button>
        </div>

        <button
          type="button"
          data-skydive-id="mail-compose-btn"
          onClick={() => onToggleCompose(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PenSquare className="w-3.5 h-3.5" />
          Compose
        </button>
      </div>

      {/* Main Split */}
      <div className="flex flex-1 min-h-0">
        {/* List */}
        <div className="w-[220px] shrink-0 border-r border-slate-200/80 overflow-y-auto skydive-scroll">
          {visibleEmails.map((msg) => {
            const selected = !composeOpen && activeEmail?.id === msg.id;
            return (
              <button
                key={msg.id}
                type="button"
                data-skydive-id={`mail-item-${msg.id}`}
                onClick={() => {
                  onToggleCompose(false);
                  onSelectEmail(msg.id);
                }}
                className={`w-full text-left px-3.5 py-3 border-b border-slate-100 transition-colors cursor-pointer ${
                  selected ? 'bg-sky-50/80' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-xs ${msg.unread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>
                    {folder === 'inbox' ? msg.from.split('<')[0].trim() : `To: ${msg.to}`}
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">{msg.date}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-800 truncate font-medium">{msg.subject}</p>
                <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">{msg.body}</p>
              </button>
            );
          })}
          {visibleEmails.length === 0 && (
            <div className="p-4 text-xs text-slate-400">No messages in {folder}.</div>
          )}
        </div>

        {/* Reading or Compose pane */}
        <div className="flex-1 min-w-0 flex flex-col overflow-y-auto skydive-scroll">
          {composeOpen ? (
            <div className="flex flex-col h-full p-4 gap-3" data-skydive-id="mail-compose-form">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
                <label className="text-xs font-medium text-slate-500 w-14 shrink-0">To</label>
                <input
                  type="text"
                  data-skydive-id="mail-draft-to"
                  value={composeDraft.to}
                  onChange={(e) => onUpdateDraft({ to: e.target.value })}
                  placeholder="billing@client.com"
                  className="flex-1 text-[13px] text-slate-900 outline-none bg-transparent placeholder:text-slate-400"
                />
              </div>
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
                <label className="text-xs font-medium text-slate-500 w-14 shrink-0">Subject</label>
                <input
                  type="text"
                  data-skydive-id="mail-draft-subject"
                  value={composeDraft.subject}
                  onChange={(e) => onUpdateDraft({ subject: e.target.value })}
                  placeholder="Subject line"
                  className="flex-1 text-[13px] text-slate-900 outline-none bg-transparent placeholder:text-slate-400"
                />
              </div>
              <textarea
                data-skydive-id="mail-draft-body"
                value={composeDraft.body}
                onChange={(e) => onUpdateDraft({ body: e.target.value })}
                placeholder="Write your email or ask Skydive to draft it..."
                className="flex-1 w-full resize-none outline-none text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400"
              />
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onToggleCompose(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  data-skydive-id="mail-send-btn"
                  onClick={onSendDraft}
                  disabled={!composeDraft.to.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Email
                </button>
              </div>
            </div>
          ) : activeEmail ? (
            <div className="p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">
                    {activeEmail.subject}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {activeEmail.from} <span className="text-slate-300">·</span> To {activeEmail.to}
                  </p>
                </div>
                <span className="text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                  {activeEmail.date}
                </span>
              </div>
              <p className="text-[13px] leading-relaxed text-slate-700 whitespace-pre-wrap">
                {activeEmail.body}
              </p>
            </div>
          ) : (
            <div className="p-6 text-xs text-slate-400">Select an email to read.</div>
          )}
        </div>
      </div>
    </div>
  );
};
