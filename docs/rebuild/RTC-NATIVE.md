# الصوت والفيديو والمشاركة — محركنا بدل LiveKit

المرجع بيستخدم LiveKit SDK في التلات مسارات: `voice:token` (غرفة صوتية بمقاعد)، `call:token` (مكالمة ١:١)، `cast:start` (مشاركة شاشة). الواجهة بتستدعي:

```
const {Room, RoomEvent, Track} = await import("./codely-wtzx-y2S.js")
const r = await ae("voice:token", {roomId})   // {url, token}
const room = new Room({audioCaptureDefaults:{...}})
room.on(RoomEvent.TrackSubscribed, t => { if (t.kind===Track.Kind.Audio) document.body.appendChild(t.attach()) })
await room.connect(url, token)
await room.localParticipant.setMicrophoneEnabled(true)
```

## الخطة: نفس الواجهة، محرك تحتاني بتاعنا

بنستبدل **مصدر الاستيراد** في تلات مواضع في `app.js`: من `./codely-wtzx-y2S.js` إلى `./rtc-native.js`، والملف الجديد بيصدّر نفس الأسماء (`Room`, `RoomEvent`, `Track`, `createLocalTracks`, `VideoPresets`) كواجهة متوافقة فوق WebRTC الأصلي + سوكيت سيرفرنا. الواجهة (المقاعد، أزرار المايك والكاميرا، المشاركة) تفضل زي ما هي بالحرف.

### السطح المطلوب (اتحسب من الكود)
- `Room`: `connect(url, token)`, `disconnect()`, `startAudio()`, `on(ev, cb)`, `localParticipant`
- `localParticipant`: `setMicrophoneEnabled`, `setCameraEnabled`, `isCameraEnabled`, `isMicrophoneEnabled`, `publishTrack`, `trackPublications`, `permissions`
- `RoomEvent`: `Disconnected`, `ActiveSpeakersChanged`, `TrackSubscribed`, `TrackUnsubscribed`, `TrackMuted`, `TrackUnmuted`, `AudioPlaybackStatusChanged`
- `Track`: `Kind.Audio`, `Kind.Video`؛ وكل تراك فيه `attach()`, `detach()`, `kind`, `mute()`, `unmute()`
- `createLocalTracks({audio, video})` و`VideoPresets.h540.resolution`

### الإشارة على سوكيتنا
| الحدث | اتجاه | الحمولة |
| --- | --- | --- |
| `rtc:join` | عميل → سيرفر | `{scope:'room'\|'call'\|'cast', id}` → يرد `{peers:[{id,name}], polite:bool}` |
| `rtc:offer` | عميل → سيرفر → نظير | `{to, sdp}` → يوصل `{from, sdp}` |
| `rtc:answer` | عميل → سيرفر → نظير | `{to, sdp}` → يوصل `{from, sdp}` |
| `rtc:ice` | عميل → سيرفر → نظير | `{to, candidate}` → يوصل `{from, candidate}` |
| `rtc:leave` | عميل → سيرفر | `{scope, id}` |
| `rtc:peers` | سيرفر → عميل | `{scope, id, peers}` عند دخول/خروج عضو |

### الـICE
- STUN عام: `stun:stun.l.google.com:19302` و`stun:stun1.l.google.com:19302`.
- TURN: من متغيرات البيئة `TURN_URL` / `TURN_USERNAME` / `TURN_CREDENTIAL` — لو اتحطوا، بيدخلوا في `iceServers` تلقائيًا من غير أي تغيير في الكود.

### الأدوار
- «polite/impolite» بالترتيب: اللي اتصالاته أقدم هو impolite، عشان الـglare في الـoffer يتفادى.
- كل نظير عنده `RTCPeerConnection` واحدة؛ الغرفة الصوتية mesh لحد ٨.
