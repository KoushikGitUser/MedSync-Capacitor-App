import { useState } from 'react';
import { getGeminiApiKey, saveGeminiApiKey } from '@/hooks/useGeminiOcr';
import useToast from '@/hooks/useToast';

export default function GeminiApiKeyCard() {
  const { showToast } = useToast();
  const [key, setKey] = useState(getGeminiApiKey);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const isConfigured = !!key;

  const handleEdit = () => {
    setDraft(key);
    setEditing(true);
  };

  const handleSave = async () => {
    console.log('[GeminiApiKeyCard] handleSave called, draft ending:', draft.trim() ? draft.trim().slice(-6) : '(empty)');
    await saveGeminiApiKey(draft);
    setKey(draft.trim());
    setEditing(false);
    showToast({ message: 'AI key saved', type: 'success' });
  };

  const handleRemove = async () => {
    await saveGeminiApiKey('');
    setKey('');
    setEditing(false);
    showToast({ message: 'AI key removed', type: 'info' });
  };

  return (
    <div className="card p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-base">AI</span>
          <div>
            <p className="text-sm font-medium text-neutral-text">AI Invoice Scanner</p>
            <p className="text-[10px] text-neutral-muted">
              {isConfigured ? 'Active — invoice scanning uses AI' : 'Not configured — using basic OCR'}
            </p>
          </div>
        </div>
        <span
          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
            isConfigured ? 'bg-success/10 text-success' : 'bg-neutral-border text-neutral-muted'
          }`}
        >
          {isConfigured ? 'ON' : 'OFF'}
        </span>
      </div>

      {!editing && (
        <div className="flex gap-2">
          {isConfigured ? (
            <>
              <button
                type="button"
                onClick={handleEdit}
                className="flex-1 text-xs text-primary font-medium border border-primary/30 rounded-lg py-1.5"
              >
                Change Key
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="flex-1 text-xs text-danger font-medium border border-danger/30 rounded-lg py-1.5"
              >
                Remove
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleEdit}
              className="flex-1 text-xs text-white font-medium bg-primary rounded-lg py-1.5"
            >
              Add API Key
            </button>
          )}
        </div>
      )}

      {editing && (
        <div className="flex flex-col gap-2">
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="AIzaSy..."
              className="input-field text-sm pr-16"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-muted"
            >
              {show ? 'hide' : 'show'}
            </button>
          </div>
          <p className="text-[10px] text-neutral-muted">
            Enter your AI service key. Contact your administrator if you don't have one.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="flex-1 text-xs text-neutral-muted border border-neutral-border rounded-lg py-1.5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!draft.trim()}
              className="flex-1 text-xs text-white font-medium bg-primary rounded-lg py-1.5 disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
