// Toggleable Web Speech API Voice Controller for In-Tab & Cross-Tab Browser Commands

export class VoiceCommandController {
  constructor({ onCommand = null, onStateChange = null, onTranscript = null } = {}) {
    this.onCommand = onCommand;
    this.onStateChange = onStateChange;
    this.onTranscript = onTranscript;
    this.enabled = false;
    this.recognition = null;
    this._stopping = false;
    this._lastTranscriptAt = 0;
    this._lastTranscript = '';
  }

  isSupported() {
    return typeof window !== 'undefined'
      && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  getState() {
    return {
      supported: this.isSupported(),
      listening: this.enabled
    };
  }

  _emitState(extra = {}) {
    this.onStateChange?.({ ...this.getState(), ...extra });
  }

  start() {
    if (!this.isSupported()) {
      this.enabled = false;
      this._emitState({ error: 'unsupported' });
      return { ok: false, reason: 'Speech recognition not supported on this page.' };
    }
    if (this.enabled && this.recognition) return { ok: true };

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = 'en-US';
      this._stopping = false;

      rec.onresult = (ev) => {
        const res = ev?.results?.[ev.results.length - 1];
        if (!res?.isFinal) return;
        const transcript = String(res[0]?.transcript || '').replace(/\s+/g, ' ').trim();
        if (!transcript) return;
        const now = Date.now();
        if (transcript.toLowerCase() === this._lastTranscript && now - this._lastTranscriptAt < 1800) {
          return;
        }
        this._lastTranscript = transcript.toLowerCase();
        this._lastTranscriptAt = now;
        this.onTranscript?.(transcript);
        this.onCommand?.(transcript);
      };

      rec.onerror = (ev) => {
        const err = ev?.error || 'mic-error';
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          this.enabled = false;
          this._stopping = true;
          this.recognition = null;
          this._emitState({ error: 'permission_denied' });
        }
      };

      rec.onend = () => {
        if (this.enabled && !this._stopping) {
          setTimeout(() => {
            if (!this.enabled || this._stopping) return;
            try { rec.start(); } catch (_) {}
          }, 260);
        } else {
          this._emitState();
        }
      };

      rec.start();
      this.recognition = rec;
      this.enabled = true;
      this._emitState();
      return { ok: true };
    } catch (err) {
      this.enabled = false;
      this.recognition = null;
      this._emitState({ error: err?.message || 'start-failed' });
      return { ok: false, reason: err?.message || 'Could not start voice listener.' };
    }
  }

  stop() {
    this._stopping = true;
    this.enabled = false;
    try { this.recognition?.stop?.(); } catch (_) {}
    this.recognition = null;
    this._emitState();
    return { ok: true };
  }

  toggle() {
    if (this.enabled) return this.stop();
    return this.start();
  }
}
