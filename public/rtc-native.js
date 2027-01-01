/* محرك الصوت/الفيديو بتاعنا — واجهة متوافقة مع SDK اللي الواجهة بتستدعيه،
   لكن الشغل الحقيقي WebRTC أصلي + إشارة على سيرفرنا (/api/rtc/*).
   الواجهة (المقاعد، أزرار المايك والكاميرا، المشاركة) بتفضل زي المرجع بالحرف. */

export const Track = { Kind: { Audio: 'audio', Video: 'video' }, Source: { Microphone: 'microphone', Camera: 'camera', ScreenShare: 'screen_share' } };

export const RoomEvent = {
  Disconnected: 'disconnected',
  TrackSubscribed: 'trackSubscribed',
  TrackUnsubscribed: 'trackUnsubscribed',
  TrackMuted: 'trackMuted',
  TrackUnmuted: 'trackUnmuted',
  ActiveSpeakersChanged: 'activeSpeakersChanged',
  AudioPlaybackStatusChanged: 'audioPlaybackStatusChanged',
  ParticipantConnected: 'participantConnected',
  ParticipantDisconnected: 'participantDisconnected',
};

export const VideoPresets = {
  h540: { resolution: { width: 960, height: 540, frameRate: 24 } },
  h720: { resolution: { width: 1280, height: 720, frameRate: 24 } },
};

class ShimTrack {
  constructor(mediaTrack, kind, source) {
    this.kind = kind;
    this.source = source;
    this.mediaStreamTrack = mediaTrack;
    this.sid = 'T' + Math.random().toString(36).slice(2, 9);
    this._el = null;
  }
  attach() {
    if (this._el) return this._el;
    const el = document.createElement(this.kind === Track.Kind.Audio ? 'audio' : 'video');
    el.autoplay = true;
    el.playsInline = true;
    if (this.kind === Track.Kind.Video) el.style.cssText = 'width:100%;height:100%;object-fit:contain';
    el.srcObject = new MediaStream([this.mediaStreamTrack]);
    el.muted = this.kind === Track.Kind.Audio ? false : true;
    this._el = el;
    return el;
  }
  detach() {
    const el = this._el;
    this._el = null;
    return el ? [el] : [];
  }
  mute() { this.mediaStreamTrack.enabled = false; }
  unmute() { this.mediaStreamTrack.enabled = true; }
}

function dbg(what, extra) {
  try { (window.__rtcDebug = window.__rtcDebug || []).push(what + (extra ? ':' + extra : '')); } catch {}
}

function classify(kind) { return kind === 'audio' ? Track.Kind.Audio : Track.Kind.Video; }

async function getUserMediaStream(constraints) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('media_unsupported');
  return navigator.mediaDevices.getUserMedia(constraints);
}

export async function createLocalTracks(opts = {}) {
  const out = [];
  if (opts.audio) {
    const st = await getUserMediaStream({ audio: opts.audio === true ? true : opts.audio, video: false });
    for (const t of st.getAudioTracks()) out.push(new ShimTrack(t, Track.Kind.Audio, Track.Source.Microphone));
  }
  if (opts.video) {
    const v = opts.video === true ? {} : { ...opts.video };
    delete v.resolution;
    const st = await getUserMediaStream({ audio: false, video: v });
    for (const t of st.getVideoTracks()) out.push(new ShimTrack(t, Track.Kind.Video, opts.source === Track.Source.ScreenShare ? Track.Source.ScreenShare : Track.Source.Camera));
  }
  return out;
}

export class Room {
  constructor(options = {}) {
    this.options = options || {};
    this.state = 'idle';
    this._handlers = new Map();
    this._pcs = new Map();       // userId -> RTCPeerConnection
    this._names = new Map();     // userId -> name
    this._localTracks = [];      // ShimTrack[]
    this._es = null;
    this._ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    this._speaking = new Map();
    this.localParticipant = this._makeLocalParticipant();
  }

  _makeLocalParticipant() {
    const room = this;
    const lp = {
      identity: 'me',
      sid: 'me',
      permissions: { canPublish: true, canSubscribe: true },
      trackPublications: new Map(),
      isMicrophoneEnabled: false,
      isCameraEnabled: false,
      async setMicrophoneEnabled(on) {
        if (on) {
          if (!lp._mic) {
            const tracks = await createLocalTracks({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
            lp._mic = tracks;
            for (const t of tracks) await room._publish(t);
          } else for (const t of lp._mic) t.unmute();
          lp.isMicrophoneEnabled = true;
        } else {
          for (const t of lp._mic || []) t.mute();
          lp.isMicrophoneEnabled = false;
        }
        return true;
      },
      async setCameraEnabled(on) {
        if (on) {
          if (!lp._cam) {
            const tracks = await createLocalTracks({ video: { facingMode: 'user' } });
            lp._cam = tracks;
            for (const t of tracks) await room._publish(t);
          } else for (const t of lp._cam) t.unmute();
          lp.isCameraEnabled = true;
        } else {
          for (const t of lp._cam || []) t.mute();
          lp.isCameraEnabled = false;
        }
        return true;
      },
      async publishTrack(track) {
        const t = track instanceof ShimTrack ? track : new ShimTrack(track.mediaStreamTrack || track, classify(track.kind), track.source);
        await room._publish(t);
        return { track: t };
      },
    };
    return lp;
  }

  on(ev, cb) {
    if (!this._handlers.has(ev)) this._handlers.set(ev, new Set());
    this._handlers.get(ev).add(cb);
    return this;
  }
  off(ev, cb) { this._handlers.get(ev)?.delete(cb); return this; }
  _emit(ev, payload) { for (const cb of this._handlers.get(ev) || []) { try { cb(payload); } catch (e) { console.warn('rtc handler', ev, e && e.message); } } }

  async connect(url, token) {
    const scope = String(url || '').replace('native:', '') || 'voice';
    this._scope = scope;
    this._id = Number(token || 0);
    this.state = 'connecting';
    const first = await this._pollOnce();
    this.state = 'connected';
    this._timer = setInterval(() => { this._pollOnce().catch(() => {}); }, 700);
    return this;
  }

  async _pollOnce() {
    const r = await fetch(`/api/rtc/poll?scope=${encodeURIComponent(this._scope)}&id=${this._id}`, { headers: { accept: 'application/json' } });
    if (!r.ok) return null;
    const d = await r.json();
    if (Array.isArray(d.ice)) this._ice = d.ice;
    if (d.peers && !this._peersSent) {
      this._peersSent = true;
      for (const p of d.peers) { this._names.set(p.id, p.name); this._offerTo(p.id); }
    }
    for (const m of d.msgs || []) this._onSignal(m);
    return d;
  }

  _onSignal(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'welcome') {
      if (Array.isArray(msg.ice)) this._ice = msg.ice;
      this._peers = (msg.peers || []).map((p) => { this._names.set(p.id, p.name); return p.id; });
      for (const pid of this._peers) this._offerTo(pid);
      return;
    }
    if (msg.type === 'peers') {
      const ids = (msg.peers || []).map((p) => { this._names.set(p.id, p.name); return p.id; });
      for (const pid of ids) if (!this._pcs.has(pid)) { this._names.set(pid, this._names.get(pid) || ''); }
      return;
    }
    if (msg.type === 'offer') { dbg('recv-offer', msg.from); this._handleOffer(msg.from, msg.data); return; }
    if (msg.type === 'answer') { dbg('recv-answer', msg.from); this._handleAnswer(msg.from, msg.data); return; }
    if (msg.type === 'ice') { dbg('recv-ice', msg.from); this._handleIce(msg.from, msg.data); return; }
  }

  _signal(to, type, data) {
    fetch('/api/rtc/signal', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to, type, data }),
    }).catch(() => {});
  }

  _newPc(peerId) {
    const pc = new RTCPeerConnection({ iceServers: this._ice });
    this._pcs.set(peerId, pc);
    pc.onicecandidate = (e) => { if (e.candidate) { dbg('send-ice', peerId); this._signal(peerId, 'ice', e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); } };
    pc.ontrack = (e) => {
      const t = new ShimTrack(e.track, classify(e.track.kind), e.track.kind === 'audio' ? Track.Source.Microphone : Track.Source.ScreenShare);
      this._emit(RoomEvent.TrackSubscribed, t);
      if (e.track.kind === 'audio') this._watchSpeaking(peerId, e.track);
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) this._dropPeer(peerId);
    };
    for (const t of this._localTracks) { try { pc.addTrack(t.mediaStreamTrack, new MediaStream([t.mediaStreamTrack])); } catch {} }
    return pc;
  }

  async _offerTo(peerId) {
    const pc = this._pcs.get(peerId) || this._newPc(peerId);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      dbg('send-offer', peerId);
      this._signal(peerId, 'offer', { sdp: pc.localDescription.sdp, type: pc.localDescription.type });
    } catch (e) { console.warn('rtc offer', e && e.message); }
  }

  async _handleOffer(from, data) {
    const pc = this._pcs.get(from) || this._newPc(from);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      dbg('send-answer', from);
      this._signal(from, 'answer', { sdp: pc.localDescription.sdp, type: pc.localDescription.type });
    } catch (e) { dbg('ERR-answer', e && e.message); console.warn('rtc answer', e && e.message); }
  }

  async _handleAnswer(from, data) {
    const pc = this._pcs.get(from);
    if (!pc) return;
    try { if (pc.signalingState !== 'stable') await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp }); dbg('set-answer-ok', from); } catch (e) { dbg('ERR-setanswer', e && e.message); console.warn('rtc setAnswer', e && e.message); }
  }

  async _handleIce(from, data) {
    const pc = this._pcs.get(from);
    if (!pc || !data) return;
    try { await pc.addIceCandidate(data); dbg('add-ice-ok', from); } catch (e) { dbg('ERR-ice', e && e.message); }
  }

  async _publish(track) {
    this._localTracks.push(track);
    for (const [pid, pc] of this._pcs) {
      try {
        pc.addTrack(track.mediaStreamTrack, new MediaStream([track.mediaStreamTrack]));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this._signal(pid, 'offer', { sdp: pc.localDescription.sdp, type: pc.localDescription.type });
      } catch (e) { console.warn('rtc publish', e && e.message); }
    }
  }

  _watchSpeaking(peerId, mediaTrack) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this._ac = this._ac || new AC();
      const src = this._ac.createMediaStreamSource(new MediaStream([mediaTrack]));
      const an = this._ac.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        if (!this._pcs.has(peerId)) return;
        an.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const level = sum / buf.length;
        const was = this._speaking.get(peerId) || false;
        const now = level > 12;
        if (now !== was) {
          this._speaking.set(peerId, now);
          const list = [...this._speaking.entries()].filter(([, v]) => v).map(([id]) => ({ identity: String(id), sid: String(id), name: this._names.get(id) || '' }));
          this._emit(RoomEvent.ActiveSpeakersChanged, list);
        }
        this._speakTimer = setTimeout(tick, 400);
      };
      tick();
    } catch {}
  }

  _dropPeer(peerId) {
    const pc = this._pcs.get(peerId);
    if (pc) { try { pc.close(); } catch {} this._pcs.delete(peerId); }
    this._emit(RoomEvent.ParticipantDisconnected, { identity: String(peerId) });
  }

  async startAudio() { try { await (this._ac || new (window.AudioContext || window.webkitAudioContext)()).resume(); } catch {} }

  disconnect() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    for (const [, pc] of this._pcs) { try { pc.close(); } catch {} }
    this._pcs.clear();
    for (const t of this._localTracks) { try { t.mediaStreamTrack.stop(); } catch {} }
    this._localTracks = [];
    if (this._speakTimer) clearTimeout(this._speakTimer);
    this.state = 'disconnected';
    this._emit(RoomEvent.Disconnected, {});
  }
}
