import React from 'react';
import { Plus } from 'lucide-react';
import { NoteDoc } from '../../types/skydive';

interface NotesAppProps {
  notes: NoteDoc[];
  activeNoteId: string;
  onSelectNote: (id: string) => void;
  onUpdateNote: (id: string, patch: Partial<Omit<NoteDoc, 'id'>>) => void;
  onAddNote: () => void;
}

export const NotesApp: React.FC<NotesAppProps> = ({
  notes,
  activeNoteId,
  onSelectNote,
  onUpdateNote,
  onAddNote,
}) => {
  const activeNote = notes.find((n) => n.id === activeNoteId) || notes[0];
  const wordCount = activeNote
    ? activeNote.content.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="flex h-full bg-white text-[13px]">
      {/* Sidebar */}
      <aside className="w-[190px] shrink-0 border-r border-slate-200/80 bg-slate-50/50 flex flex-col">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200/70">
          <span className="text-xs font-medium text-slate-600">All Notes</span>
          <button
            type="button"
            data-skydive-id="notes-add-btn"
            aria-label="Create note"
            onClick={onAddNote}
            className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto skydive-scroll">
          {notes.map((note) => {
            const active = note.id === activeNote?.id;
            return (
              <button
                key={note.id}
                type="button"
                data-skydive-id={`note-item-${note.id}`}
                onClick={() => onSelectNote(note.id)}
                className={`w-full text-left px-3 py-2.5 border-b border-slate-100 transition-colors cursor-pointer ${
                  active ? 'bg-sky-50/90' : 'hover:bg-slate-100/70'
                }`}
              >
                <div className="font-medium text-xs text-slate-900 truncate">{note.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">{note.updatedAt}</div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Editor */}
      {activeNote && (
        <div className="flex-1 min-w-0 flex flex-col p-5 gap-3">
          <input
            type="text"
            data-skydive-id="notes-title-input"
            value={activeNote.title}
            onChange={(e) => onUpdateNote(activeNote.id, { title: e.target.value, updatedAt: 'Just now' })}
            className="font-display text-lg font-semibold text-slate-900 outline-none bg-transparent"
          />
          <textarea
            data-skydive-id="notes-content-input"
            value={activeNote.content}
            onChange={(e) => onUpdateNote(activeNote.id, { content: e.target.value, updatedAt: 'Just now' })}
            className="flex-1 w-full resize-none outline-none text-[13.5px] leading-relaxed text-slate-700 skydive-scroll"
          />
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
            <span>Updated {activeNote.updatedAt}</span>
            <span>{wordCount} words</span>
          </div>
        </div>
      )}
    </div>
  );
};
