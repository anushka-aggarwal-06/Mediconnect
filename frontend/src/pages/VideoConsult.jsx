import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as consultService from '../services/consultService';
import * as documentService from '../services/documentService';
import { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import Spinner from '../components/ui/Spinner';
import ErrorAlert from '../components/ui/ErrorAlert';

// VIDEO CONSULTATION (WebRTC). Flow:
//  1. POST /consults/:id/token  -> short-lived room token + STUN/TURN servers (server checks you belong to this appointment)
//  2. Socket.io connects with that token; the patient waits in the WAITING ROOM until the doctor admits
//  3. doctor creates an SDP offer -> patient answers -> both exchange ICE candidates (signalling relayed by Socket.io)
//  4. audio/video then flow peer-to-peer (or through the TURN relay when a direct path is impossible)
export default function VideoConsult() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;        // the toast object changes on every toast; a ref keeps the call effect from restarting
  const navigate = useNavigate();

  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const pcRef = useRef(null);
  const socketRef = useRef(null);
  const streamRef = useRef(null);
  const pendingIce = useRef([]);
  const chatEnd = useRef(null);

  const [phase, setPhase] = useState('starting');        // starting | waiting | admit | live | ended | error
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [patientWaiting, setPatientWaiting] = useState(false);
  const [conn, setConn] = useState('new');
  const [route, setRoute] = useState('');                // "direct" or "relay (TURN)"
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(0);

  const teardownPeer = useCallback(() => {
    if (pcRef.current) { pcRef.current.ontrack = null; pcRef.current.onicecandidate = null; pcRef.current.close(); pcRef.current = null; }
    pendingIce.current = [];
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
  }, []);

  // Shows whether the media really flows directly or through the TURN relay (this is the proof for the "two networks" test)
  const detectRoute = async (pc) => {
    try {
      const stats = await pc.getStats();
      let pairId; stats.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pairId = r.selectedCandidatePairId; });
      stats.forEach((r) => { if (r.type === 'candidate-pair' && (r.id === pairId || r.selected)) { const local = stats.get(r.localCandidateId); setRoute(local?.candidateType === 'relay' ? 'relay (TURN)' : 'direct (peer-to-peer)'); } });
    } catch { /* stats not supported */ }
  };

  const makePeer = useCallback((iceServers) => {
    teardownPeer();
    const pc = new RTCPeerConnection({ iceServers });
    streamRef.current?.getTracks().forEach((t) => pc.addTrack(t, streamRef.current));
    pc.ontrack = (e) => { if (remoteVideo.current) remoteVideo.current.srcObject = e.streams[0]; };
    pc.onicecandidate = (e) => { if (e.candidate) socketRef.current?.emit('webrtc:ice-candidate', { candidate: e.candidate }); };
    pc.onconnectionstatechange = () => { setConn(pc.connectionState); if (pc.connectionState === 'connected') detectRoute(pc); };
    pcRef.current = pc;
    return pc;
  }, [teardownPeer]);

  useEffect(() => {
    let cancelled = false;
    let iceServers = [];

    (async () => {
      try {
        const info = await consultService.token(id);               // 1) room token
        if (cancelled) return;
        setRole(info.role); iceServers = info.iceServers;
        try {
          streamRef.current = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });   // needs HTTPS (or localhost)
        } catch { throw new Error('Camera/microphone access was blocked. Allow it in the browser and make sure the site is opened over HTTPS (or localhost).'); }
        if (cancelled) { streamRef.current.getTracks().forEach((t) => t.stop()); return; }
        if (localVideo.current) localVideo.current.srcObject = streamRef.current;

        const socket = consultService.connect(info.token);          // 2) signalling connection
        socketRef.current = socket;
        socket.on('connect', () => socket.emit('consult:join'));
        socket.on('connect_error', (e) => { setError(e.message || 'Could not connect'); setPhase('error'); });

        socket.on('consult:waiting', () => setPhase('waiting'));
        socket.on('consult:state', ({ admitted }) => setPhase(admitted ? 'live' : 'admit'));
        socket.on('consult:patient-waiting', () => { setPatientWaiting(true); setPhase('admit'); });
        socket.on('consult:admitted', () => setPhase('live'));
        socket.on('consult:ready', async () => {                    // 3) the doctor starts the negotiation
          setPhase('live'); setPatientWaiting(false);
          const pc = makePeer(iceServers);
          if (info.role === 'doctor') {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit('webrtc:offer', { sdp: pc.localDescription });
          }
        });
        socket.on('webrtc:offer', async ({ sdp }) => {
          const pc = pcRef.current || makePeer(iceServers);
          await pc.setRemoteDescription(sdp);
          pendingIce.current.forEach((c) => pc.addIceCandidate(c).catch(() => {})); pendingIce.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('webrtc:answer', { sdp: pc.localDescription });
        });
        socket.on('webrtc:answer', async ({ sdp }) => {
          const pc = pcRef.current; if (!pc) return;
          await pc.setRemoteDescription(sdp);
          pendingIce.current.forEach((c) => pc.addIceCandidate(c).catch(() => {})); pendingIce.current = [];
        });
        socket.on('webrtc:ice-candidate', async ({ candidate }) => {
          const pc = pcRef.current;
          if (!pc || !pc.remoteDescription) { pendingIce.current.push(candidate); return; }   // queue until the remote description is set
          pc.addIceCandidate(candidate).catch(() => {});
        });
        socket.on('consult:left', ({ role: who }) => { toastRef.current.info(`The ${who} left the call.`); teardownPeer(); setConn('new'); setRoute(''); if (info.role === 'doctor') setPhase('admit'); });
        socket.on('consult:ended', () => { teardownPeer(); setPhase('ended'); });
        socket.on('chat:history', setMessages);
        socket.on('chat:message', (m) => setMessages((list) => [...list, m]));
      } catch (err) { if (!cancelled) { setError(err.response ? getErrorMessage(err) : err.message); setPhase('error'); } }
    })();

    return () => {                                                  // cleanup: leave the room, stop camera + microphone
      cancelled = true;
      socketRef.current?.disconnect(); socketRef.current = null;
      teardownPeer();
      streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    };
  }, [id, makePeer, teardownPeer]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const toggle = (kind) => {
    const tracks = kind === 'audio' ? streamRef.current?.getAudioTracks() : streamRef.current?.getVideoTracks();
    tracks?.forEach((t) => { t.enabled = !t.enabled; });
    if (kind === 'audio') setMuted((m) => !m); else setCamOff((c) => !c);
  };
  const send = (e) => { e.preventDefault(); if (!text.trim()) return; socketRef.current?.emit('chat:message', { text }, (r) => { if (!r?.ok) toast.error('Message not sent'); }); setText(''); };
  const share = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { const doc = await consultService.uploadFile(id, file, setUploading); socketRef.current?.emit('consult:file', { documentId: doc.id }); toast.success('File shared.'); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setUploading(0); }
  };
  const open = async (m) => { try { await documentService.download({ id: m.documentId, originalName: m.text.replace('Shared a file: ', '') }); } catch (err) { toast.error(getErrorMessage(err)); } };
  const leave = () => navigate(role === 'doctor' ? `/app/doctor/appointments/${id}` : '/app/patient/appointments');

  if (phase === 'starting') return <Spinner text="Preparing your consultation room..." />;
  if (phase === 'error') return <><ErrorAlert message={error} /><button className="btn btn-outline-secondary" onClick={leave}>Back</button></>;

  const overlay = phase === 'waiting' ? { icon: 'bi-hourglass-split', title: 'You are in the waiting room', body: 'Your doctor will admit you shortly. Please keep this page open.' }
    : phase === 'admit' && role === 'doctor' ? { icon: 'bi-person-check', title: patientWaiting ? 'Patient is waiting' : 'Waiting for the patient', body: patientWaiting ? 'Admit the patient to start the video call.' : 'The patient has not joined yet.' }
    : phase === 'ended' ? { icon: 'bi-check-circle', title: 'Consultation ended', body: 'Thank you. You can close this page.' }
    : phase === 'live' && conn !== 'connected' ? { icon: 'bi-camera-video', title: conn === 'failed' ? 'Connection failed' : 'Connecting...', body: conn === 'failed' ? 'A TURN relay may be needed on your network.' : 'Waiting for the other person\'s video.' } : null;

  return (
    <>
      <PageHeader title="Video consultation" subtitle={`You joined as the ${role}. Connection: ${conn}${route ? ` · ${route}` : ''}`}>
        <button className="btn btn-outline-secondary" onClick={leave}><i className="bi bi-box-arrow-left me-1" />Leave</button>
      </PageHeader>
      <div className="row g-3">
        <div className="col-lg-8">
          <div className="video-stage">
            <video ref={remoteVideo} className="remote" autoPlay playsInline data-testid="remote-video" />
            <video ref={localVideo} className="local" autoPlay playsInline muted data-testid="local-video" />
            {overlay && <div className="video-overlay"><i className={`bi ${overlay.icon} display-4 mb-2`} /><h5>{overlay.title}</h5><p className="mb-3">{overlay.body}</p>
              {phase === 'admit' && role === 'doctor' && patientWaiting && <button className="btn btn-success" onClick={() => socketRef.current?.emit('consult:admit')}>Admit patient</button>}
              {phase === 'ended' && <button className="btn btn-light" onClick={leave}>Close</button>}</div>}
          </div>
          <div className="d-flex gap-2 justify-content-center mt-3 flex-wrap">
            <button className={`btn ${muted ? 'btn-danger' : 'btn-outline-secondary'}`} onClick={() => toggle('audio')} aria-pressed={muted}><i className={`bi ${muted ? 'bi-mic-mute' : 'bi-mic'} me-1`} />{muted ? 'Unmute' : 'Mute'}</button>
            <button className={`btn ${camOff ? 'btn-danger' : 'btn-outline-secondary'}`} onClick={() => toggle('video')} aria-pressed={camOff}><i className={`bi ${camOff ? 'bi-camera-video-off' : 'bi-camera-video'} me-1`} />{camOff ? 'Camera on' : 'Camera off'}</button>
            {role === 'doctor' && phase !== 'ended' && <button className="btn btn-danger" onClick={() => socketRef.current?.emit('consult:end')}><i className="bi bi-telephone-x me-1" />End consultation</button>}
          </div>
          {role === 'doctor' && <p className="text-center small mt-2 mb-0"><Link to={`/app/doctor/appointments/${id}`}>Open appointment (notes &amp; prescription)</Link></p>}
        </div>
        <div className="col-lg-4"><div className="card h-100"><div className="card-body d-flex flex-column">
          <h6 className="mb-2"><i className="bi bi-chat-dots me-1" />Chat &amp; files</h6>
          <div className="chat-box flex-grow-1 mb-2" aria-live="polite">
            {messages.length === 0 && <div className="text-muted small">Messages are saved (encrypted) with this appointment.</div>}
            {messages.map((m) => (
              <div key={m.id} className={`chat-msg ${m.sender === user.id ? 'mine' : ''}`}>
                <div className="small opacity-75">{m.senderName}</div>
                {m.kind === 'file' ? <button className="btn btn-link p-0 text-reset" onClick={() => open(m)}><i className="bi bi-paperclip me-1" />{m.text.replace('Shared a file: ', '')}</button> : m.text}
              </div>))}
            <div ref={chatEnd} />
          </div>
          {uploading > 0 && <div className="progress mb-2" style={{ height: 6 }}><div className="progress-bar" style={{ width: `${uploading}%` }} /></div>}
          <form onSubmit={send} className="d-flex gap-2">
            <label className="btn btn-outline-secondary mb-0" title="Share a file (PDF, JPG, PNG)"><i className="bi bi-paperclip" /><input type="file" hidden accept=".pdf,image/jpeg,image/png,image/webp" onChange={share} /></label>
            <input className="form-control" aria-label="Chat message" placeholder="Type a message" maxLength="1000" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-primary" aria-label="Send"><i className="bi bi-send" /></button>
          </form>
        </div></div></div>
      </div>
    </>
  );
}
