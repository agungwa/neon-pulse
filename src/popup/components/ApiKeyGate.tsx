import { useState } from 'react';
import { saveSettings } from '../../core/storage/settings';

export function ApiKeyGate({ onSaved }: { onSaved: () => void }) {
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const trimmed = key.trim();
    if (!trimmed.startsWith('napi_')) {
      setError('Neon API keys start with "napi_"');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveSettings({ apiKey: trimmed });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="popup gate">
      <h1>Welcome</h1>
      <p>
        Paste a Neon API key to start monitoring your billing. Create one in the Neon Console under
        Account → API keys.
      </p>
      <input
        type="password"
        placeholder="napi_…"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void save()}
        autoFocus
      />
      {error && <div className="error-banner">{error}</div>}
      <button className="primary" onClick={() => void save()} disabled={saving || !key.trim()}>
        {saving ? 'Saving…' : 'Save key'}
      </button>
      <p className="muted small">
        The key is stored only in this browser (chrome.storage.local) and sent only to
        console.neon.tech.
      </p>
    </div>
  );
}
