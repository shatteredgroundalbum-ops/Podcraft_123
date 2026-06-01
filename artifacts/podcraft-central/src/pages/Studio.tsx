import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { useMediaStore } from '../store/MediaStore';
import type { MediaAsset } from '../store/MediaStore';
import { useAuth } from '../store/AuthStore';
import { useOpenDAW } from '../hooks/useOpenDAW';
import { useAIProducer } from '../hooks/useAIProducer';
import {
  MicIcon, SquareIcon, SaveIcon, DownloadIcon, SlidersHorizontalIcon,
  UploadIcon, Wand2Icon, SparklesIcon, FileTextIcon, Music2Icon,
  XIcon, ZapIcon, PlayIcon, Volume2Icon, SendIcon, LoaderIcon,
  Settings2Icon, ChevronDownIcon, PlusIcon, ZoomInIcon, ZoomOutIcon,
  Headphones, RotateCcwIcon, RotateCwIcon, HistoryIcon,
  AlertCircleIcon, CheckCircle2Icon, ExpandIcon, MoreHorizontalIcon,
  StickyNoteIcon, MessageSquareIcon, FileOutputIcon,
} from 'lucide-react';

type AITab = 'chat' | 'assistant' | 'notes';

interface TrackDef {
  id: string;
  name: string;
  type: 'mic' | 'music' | 'sfx';
  color: string;
  waveColor: string;
  volume: number;
  muted: boolean;
  soloed: boolean;
}

const TRACKS: TrackDef[] = [
  { id: 'host-a', name: 'Host A', type: 'mic', color: '#818cf8', waveColor: '#6366f1', volume: 85, muted: false, soloed: false },
  { id: 'host-b', name: 'Host B', type: 'mic', color: '#60a5fa', waveColor: '#3b82f6', volume: 78, muted: false, soloed: false },
  { id: 'interview', name: 'Interview', type: 'mic', color: '#34d399', waveColor: '#10b981', volume: 72, muted: false, soloed: false },
  { id: 'music-bed', name: 'Music Bed', type: 'music', color: '#fbbf24', waveColor: '#f59e0b', volume: 45, muted: false, soloed: false },
  { id: 'sfx', name: 'SFX', type: 'sfx', color: '#f87171', waveColor: '#ef4444', volume: 60, muted: false, soloed: false },
];

const MIXER_CHANNELS = [
  { id: 'host-a', label: 'Host A', db: -3.2, pan: 0 },
  { id: 'host-b', label: 'Host B', db: -2.1, pan: -10 },
  { id: 'interview', label: 'Interview', db: -4.8, pan: 5 },
  { id: 'music-bed', label: 'Music Bed', db: -9.0, pan: 0 },
  { id: 'sfx', label: 'SFX', db: -7.5, pan: 0 },
  { id: 'master', label: 'Master', db: -1.0, pan: 0 },
];

function generateWave(seed: number, width: number, height: number, hasAudio: boolean): string {
  if (!hasAudio) return '';
  const pts: string[] = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const amp = (Math.sin(i * 0.7 + seed) * 0.4 + Math.sin(i * 1.3 + seed * 2) * 0.3 + Math.sin(i * 2.1 + seed) * 0.2) * 0.9;
    const y = height / 2 + amp * (height / 2) * 0.85;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function Studio() {
  const navigate = useNavigate();
  const { mediaAssets, episodes, addAsset } = useMediaStore();
  const { user } = useAuth();
  const daw = useOpenDAW();
  const ai = useAIProducer();

  const [aiTab, setAiTab] = useState<AITab>('chat');
  const [aiInput, setAiInput] = useState('');
  const [aiNotes, setAiNotes] = useState('');

  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [permissionError, setPermissionError] = useState('');

  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [inputLevel, setInputLevel] = useState<number[]>(Array(16).fill(0));
  const [outputLevel] = useState<number[]>(Array(16).fill(0).map((_, i) => Math.random() * 0.6));
  const [rawMeterPeak, setRawMeterPeak] = useState(0);
  const [rawMeterRms, setRawMeterRms] = useState(0);
  const [inputVolume, setInputVolume] = useState(80);

  const [scriptTitle, setScriptTitle] = useState('');
  const [scriptText, setScriptText] = useState('');

  const [showMixer, setShowMixer] = useState(false);
  const [mixerPos, setMixerPos] = useState({ x: 200, y: 200 });
  const [tracks, setTracks] = useState<TrackDef[]>(TRACKS);
  const [hasAudioOnTracks, setHasAudioOnTracks] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);

  const mixerDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const handleMixerDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    mixerDragRef.current = { startX: e.clientX, startY: e.clientY, origX: mixerPos.x, origY: mixerPos.y };
    const onMove = (me: MouseEvent) => {
      if (!mixerDragRef.current) return;
      setMixerPos({
        x: mixerDragRef.current.origX + me.clientX - mixerDragRef.current.startX,
        y: mixerDragRef.current.origY + me.clientY - mixerDragRef.current.startY,
      });
    };
    const onUp = () => {
      mixerDragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [mixerPos]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number>(0);
  const timerRef = useRef<number>(0);
  const aiMessagesEndRef = useRef<HTMLDivElement | null>(null);

  const engineReady = daw.status === 'ready';
  const displayMeterBars = engineReady ? daw.meterBars : inputLevel;
  const meterPeak = engineReady ? daw.meterPeak : rawMeterPeak;

  const wordCount = scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0;
  const charCount = scriptText.length;

  useEffect(() => {
    if (!engineReady) {
      navigator.mediaDevices?.enumerateDevices().then((devs) => {
        setDevices(devs.filter((d) => d.kind === 'audioinput'));
      }).catch(() => {});
    }
    return () => {
      stopStream();
      cancelAnimationFrame(animFrameRef.current);
      clearInterval(timerRef.current);
      if (engineReady) { daw.stopMeterMonitoring(); daw.stopEngineRecording(); }
    };
  }, [engineReady]);

  useEffect(() => {
    aiMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ai.messages, ai.streamingText]);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (gainNodeRef.current) { try { gainNodeRef.current.disconnect(); } catch { /* ignore */ } gainNodeRef.current = null; }
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    cancelAnimationFrame(animFrameRef.current);
    setInputLevel(Array(16).fill(0));
    setRawMeterPeak(0);
    setRawMeterRms(0);
    if (engineReady) daw.stopMeterMonitoring();
  };

  const animateMeter = (analyser: AnalyserNode) => {
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteFrequencyData(data);
      const bars = Array(16).fill(0).map((_, i) => {
        const idx = Math.floor((i / 16) * data.length);
        return data[idx] / 255;
      });
      setInputLevel(bars);
      const peak = Math.max(...bars);
      const rms = Math.sqrt(bars.reduce((s, v) => s + v * v, 0) / bars.length);
      setRawMeterPeak(peak);
      setRawMeterRms(rms);
      animFrameRef.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const requestMic = async (deviceId?: string): Promise<MediaStream | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
      });
      setPermissionError('');
      return stream;
    } catch (err: unknown) {
      if (err instanceof Error) {
        if (err.name === 'NotAllowedError') setPermissionError('Microphone access denied.');
        else setPermissionError('Could not access microphone: ' + err.message);
      }
      return null;
    }
  };

  const handleOpenSetup = async () => {
    if (engineReady) {
      await daw.requestMicPermission().catch(() => {});
      setIsSetupOpen(true);
    } else {
      const stream = await requestMic();
      if (!stream) { setIsSetupOpen(true); return; }
      stream.getTracks().forEach((t) => t.stop());
      const devs = await navigator.mediaDevices.enumerateDevices();
      setDevices(devs.filter((d) => d.kind === 'audioinput'));
      setIsSetupOpen(true);
    }
  };

  const displayDevices = engineReady && daw.devices.length > 0
    ? daw.devices.map((d) => ({ deviceId: d.deviceId, label: d.label, kind: 'audioinput' as MediaDeviceKind, groupId: '', toJSON: () => ({}) } as MediaDeviceInfo))
    : devices;

  const handleRecord = async () => {
    if (!deviceLabel && displayDevices.length === 0) { await handleOpenSetup(); return; }
    if (!deviceLabel) { setIsSetupOpen(true); return; }
    const stream = await requestMic(selectedDeviceId || undefined);
    if (!stream) return;
    streamRef.current = stream;
    let recordingStream = stream;

    if (engineReady) {
      daw.startMeterMonitoring(selectedDeviceId || undefined);
      daw.startEngineRecording();
    } else {
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const gainNode = audioCtx.createGain();
      gainNode.gain.value = inputVolume / 100;
      gainNodeRef.current = gainNode;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(gainNode);
      gainNode.connect(analyser);
      analyserRef.current = analyser;
      animateMeter(analyser);
      const dest = audioCtx.createMediaStreamDestination();
      gainNode.connect(dest);
      recordingStream = dest.stream;
    }

    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
    const mr = new MediaRecorder(recordingStream, { mimeType });
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mr.mimeType });
      const url = URL.createObjectURL(blob);
      setRecordingUrl(url);
      const name = `Recording_${new Date().toISOString().slice(0, 10)}_${Date.now()}.webm`;
      addAsset({ name, category: 'studio', source: 'recording', size: blob.size, type: mr.mimeType, addedBy: user?.name || 'Studio Creator', tags: ['raw'], description: `Raw recording (${formatTime(recordingTime)})` });
      setHasAudioOnTracks(true);
      stopStream();
    };
    mr.start(250);
    mediaRecorderRef.current = mr;
    setIsRecording(true);
    setRecordingTime(0);
    timerRef.current = window.setInterval(() => setRecordingTime((p) => p + 1), 1000);
  };

  const handleStop = () => {
    if (isRecording) {
      clearInterval(timerRef.current);
      setIsRecording(false);
      mediaRecorderRef.current?.stop();
      if (engineReady) daw.stopEngineRecording();
    } else if (engineReady) {
      daw.stop();
    }
  };

  const handlePlay = () => { if (engineReady) daw.play(); };

  const formatTime = (s: number) => {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const peakDb = meterPeak > 0 ? (20 * Math.log10(meterPeak)).toFixed(1) : '-∞';
  const outputDb = '-6.0';

  const toggleMute = (id: string) => setTracks((prev) => prev.map((t) => t.id === id ? { ...t, muted: !t.muted } : t));
  const toggleSolo = (id: string) => setTracks((prev) => prev.map((t) => t.id === id ? { ...t, soloed: !t.soloed } : t));

  const handleAISend = async () => {
    const msg = aiInput.trim();
    if (!msg) return;
    setAiInput('');
    await ai.sendMessage(msg);
  };

  const scriptLines = scriptText.split('\n');

  const timelineMarkers = Array.from({ length: 13 }, (_, i) => i * 5);

  return (
    <AppLayout title={
      <div><h1 className="text-xl font-bold text-gray-900">Studio</h1>
        <p className="text-sm font-normal text-gray-500 mt-0.5">Record, mix, and master your podcast.</p></div>
    }>
      <div className="flex flex-col bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm"
        style={{ height: 'calc(100vh - 112px)', minHeight: 600 }}>

        {/* ── Status Bar ─────────────────────────────────────────── */}
        <header className="h-12 bg-gray-950 flex items-center justify-between px-4 flex-shrink-0 gap-3">
          <div className="flex items-center gap-4 h-full overflow-x-auto">
            {/* ON AIR */}
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded border flex-shrink-0 text-xs font-bold tracking-widest ${isRecording ? 'border-red-500 bg-red-500/10 text-red-400' : 'border-gray-700 bg-gray-800 text-gray-500'}`}>
              <div className={`w-1.5 h-1.5 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-gray-600'}`} />
              ON AIR
            </div>
            <div className="h-5 w-px bg-gray-700 flex-shrink-0" />
            {/* Device */}
            <div className="flex items-center gap-1.5 cursor-pointer flex-shrink-0" onClick={handleOpenSetup}>
              <div className={`w-1.5 h-1.5 rounded-full ${deviceLabel ? 'bg-green-400' : 'bg-gray-600'}`} />
              <div className="flex flex-col leading-none">
                <span className="text-[9px] text-gray-500 uppercase tracking-wider">Device</span>
                <span className={`text-xs font-medium ${deviceLabel ? 'text-gray-200' : 'text-gray-500'}`}>{deviceLabel || 'Not Connected'}</span>
              </div>
            </div>
            <div className="h-5 w-px bg-gray-700 flex-shrink-0" />
            {/* Timer */}
            <div className="flex flex-col leading-none flex-shrink-0">
              <span className="text-[9px] text-gray-500 uppercase tracking-wider">Timer</span>
              <span className="text-xs font-mono font-bold text-gray-100 tabular-nums">{formatTime(recordingTime)}</span>
            </div>
            <div className="h-5 w-px bg-gray-700 flex-shrink-0" />
            {/* Episode */}
            <div className="flex flex-col leading-none flex-shrink-0">
              <span className="text-[9px] text-gray-500 uppercase tracking-wider">Episode</span>
              <select className="appearance-none bg-transparent text-xs font-medium text-gray-200 focus:outline-none cursor-pointer"
                value={selectedEpisodeId || ''} onChange={(e) => setSelectedEpisodeId(e.target.value)}>
                <option value="" className="bg-gray-900">None</option>
                {episodes.map((ep) => <option key={ep.id} value={ep.id} className="bg-gray-900">{ep.title}</option>)}
              </select>
            </div>
            {engineReady && (
              <>
                <div className="h-5 w-px bg-gray-700 flex-shrink-0" />
                <div className="flex items-center gap-1 flex-shrink-0">
                  <ZapIcon className="w-3 h-3 text-violet-400" />
                  <span className="text-xs font-medium text-violet-300">{daw.bpm} BPM</span>
                  {daw.cpuLoad > 0 && <span className="text-[10px] text-gray-500 ml-1">CPU {Math.round(daw.cpuLoad * 100)}%</span>}
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={() => setShowMixer((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium border transition-colors ${showMixer ? 'bg-violet-600 border-violet-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-300 hover:bg-gray-700'}`}>
              <SlidersHorizontalIcon className="w-3 h-3" /> Mixer
            </button>
            <button onClick={() => navigate('/projects')}
              className="px-3 py-1 border border-gray-700 text-gray-400 rounded text-xs font-medium hover:bg-gray-800">
              Exit
            </button>
          </div>
        </header>

        {/* ── Main Workspace ──────────────────────────────────────── */}
        <div className="flex flex-1 overflow-hidden">

          {/* LEFT: Script + Recorder */}
          <div className="flex flex-col flex-1 overflow-hidden border-r border-gray-200">

            {/* Script Panel */}
            <div className="flex flex-col border-b border-gray-200" style={{ flex: '0 0 42%', minHeight: 0 }}>
              {/* Script toolbar */}
              <div className="flex items-center gap-1 px-3 py-2 bg-gray-50 border-b border-gray-200 flex-shrink-0">
                <FileTextIcon className="w-3.5 h-3.5 text-violet-600 mr-1 flex-shrink-0" />
                <span className="text-xs font-semibold text-gray-700 mr-2 flex-shrink-0">Script</span>
                <div className="h-4 w-px bg-gray-200 mx-1" />
                <button onClick={() => { if (window.confirm('Clear script?')) { setScriptText(''); setScriptTitle(''); } }}
                  className="flex items-center gap-1 px-2 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 transition-colors">
                  <FileTextIcon className="w-3 h-3" /> New
                </button>
                <label className="flex items-center gap-1 px-2 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 transition-colors cursor-pointer">
                  <UploadIcon className="w-3 h-3" /> Import
                  <input type="file" accept=".txt,.md" className="hidden" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => { setScriptText(ev.target?.result as string ?? ''); setScriptTitle(file.name.replace(/\.[^.]+$/, '')); };
                    reader.readAsText(file);
                  }} />
                </label>
                <button className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-violet-600 text-white hover:bg-violet-700 transition-colors">
                  <Wand2Icon className="w-3 h-3" /> AI Write
                </button>
                <div className="h-4 w-px bg-gray-200 mx-1" />
                <button title="Undo" className="p-1 rounded text-gray-500 hover:bg-gray-200"><RotateCcwIcon className="w-3.5 h-3.5" /></button>
                <button title="Redo" className="p-1 rounded text-gray-500 hover:bg-gray-200"><RotateCwIcon className="w-3.5 h-3.5" /></button>
                <div className="h-4 w-px bg-gray-200 mx-1" />
                <button className="flex items-center gap-1 px-2 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 border border-gray-200">
                  <HistoryIcon className="w-3 h-3" /> Versions <ChevronDownIcon className="w-3 h-3 ml-0.5" />
                </button>
                <div className="flex-1" />
                {scriptText && (
                  <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(scriptText)}`}
                    download={`${scriptTitle || 'script'}.txt`}
                    className="p-1 rounded text-gray-400 hover:bg-gray-200 hover:text-gray-700" title="Download script">
                    <DownloadIcon className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Script editor area */}
              <div className="flex flex-1 overflow-hidden bg-white">
                {/* Line numbers */}
                <div className="bg-gray-50 border-r border-gray-100 py-3 px-2 text-right flex-shrink-0 overflow-hidden"
                  style={{ minWidth: 40, width: 40 }}>
                  {(scriptText || '\n').split('\n').map((_, i) => (
                    <div key={i} className="text-xs text-gray-400 leading-6 tabular-nums select-none font-mono">{i + 1}</div>
                  ))}
                </div>
                {/* Text area */}
                <div className="flex-1 overflow-auto">
                  <textarea
                    className="w-full h-full min-h-full p-3 resize-none focus:outline-none text-gray-800 text-sm leading-6 font-mono bg-white"
                    placeholder={`Write your episode script here…\n\nTips:\n• Start with a strong hook in the first 30 seconds\n• Break into clear segments with transitions\n• Write how you speak, not how you write`}
                    value={scriptText}
                    onChange={(e) => setScriptText(e.target.value)}
                    spellCheck
                  />
                </div>
              </div>

              {/* Script footer */}
              <div className="flex items-center gap-4 px-4 py-1.5 bg-gray-50 border-t border-gray-100 text-xs text-gray-400 flex-shrink-0">
                <span>Words: <span className="text-gray-600 font-medium">{wordCount}</span></span>
                <span>Characters: <span className="text-gray-600 font-medium">{charCount}</span></span>
                <div className="flex-1" />
                <span className="italic">Saved 2m ago</span>
              </div>
            </div>

            {/* Recorder Panel */}
            <div className="flex flex-col flex-1 overflow-hidden bg-white relative">
              {/* Recorder toolbar */}
              <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 border-b border-gray-200 flex-shrink-0">
                <span className="text-xs font-semibold text-gray-700 mr-1">Recorder</span>
                <div className="h-4 w-px bg-gray-200" />
                <button className="flex items-center gap-1 px-2 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 border border-gray-200">
                  Edit Tools <ChevronDownIcon className="w-3 h-3 ml-0.5" />
                </button>
                <button className="flex items-center gap-1 px-2 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 border border-gray-200">
                  <PlusIcon className="w-3 h-3" /> Marker
                </button>
                <div className="flex-1" />
                <div className="flex items-center gap-1">
                  <button onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.25))} className="p-1 rounded text-gray-500 hover:bg-gray-200" title="Zoom out"><ZoomOutIcon className="w-3.5 h-3.5" /></button>
                  <span className="text-xs text-gray-400 w-10 text-center tabular-nums">{Math.round(zoomLevel * 100)}%</span>
                  <button onClick={() => setZoomLevel((z) => Math.min(4, z + 0.25))} className="p-1 rounded text-gray-500 hover:bg-gray-200" title="Zoom in"><ZoomInIcon className="w-3.5 h-3.5" /></button>
                </div>
              </div>

              {/* Track area */}
              <div className="flex-1 flex overflow-auto">
                {/* Track headers */}
                <div className="flex-shrink-0 border-r border-gray-200 bg-gray-50" style={{ width: 120 }}>
                  {/* Timeline corner */}
                  <div className="h-7 border-b border-gray-200 bg-gray-100" />
                  {tracks.map((track) => (
                    <div key={track.id} className="flex items-center gap-1.5 px-2 h-12 border-b border-gray-100">
                      <div className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: track.color + '22' }}>
                        {track.type === 'mic' ? (
                          <MicIcon className="w-2.5 h-2.5" style={{ color: track.color }} />
                        ) : track.type === 'music' ? (
                          <Music2Icon className="w-2.5 h-2.5" style={{ color: track.color }} />
                        ) : (
                          <ZapIcon className="w-2.5 h-2.5" style={{ color: track.color }} />
                        )}
                      </div>
                      <span className="text-xs font-medium text-gray-700 truncate flex-1">{track.name}</span>
                      <div className="flex gap-0.5 flex-shrink-0">
                        <button onClick={() => toggleMute(track.id)}
                          className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center transition-colors ${track.muted ? 'bg-amber-400 text-white' : 'bg-gray-200 text-gray-500 hover:bg-gray-300'}`}>M</button>
                        <button onClick={() => toggleSolo(track.id)}
                          className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center transition-colors ${track.soloed ? 'bg-violet-500 text-white' : 'bg-gray-200 text-gray-500 hover:bg-gray-300'}`}>S</button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Timeline + waveforms */}
                <div className="flex-1 overflow-x-auto">
                  <div style={{ minWidth: `${600 * zoomLevel}px` }}>
                    {/* Timeline ruler */}
                    <div className="h-7 border-b border-gray-200 bg-gray-100 flex items-end pb-1 px-0 relative">
                      {timelineMarkers.map((min) => (
                        <div key={min} className="absolute flex flex-col items-start" style={{ left: `${(min / 60) * 100}%` }}>
                          <span className="text-[9px] text-gray-400 font-mono ml-1">{String(min).padStart(2, '0')}:00</span>
                          <div className="w-px h-2 bg-gray-300 ml-1" />
                        </div>
                      ))}
                    </div>

                    {/* Track rows */}
                    {tracks.map((track, ti) => (
                      <div key={track.id} className="h-12 border-b border-gray-100 flex items-center relative"
                        style={{ opacity: track.muted ? 0.35 : 1 }}>
                        <div className="absolute inset-1 rounded overflow-hidden"
                          style={{ backgroundColor: track.color + '10' }}>
                          {hasAudioOnTracks ? (
                            <svg width="100%" height="100%" preserveAspectRatio="none">
                              <path d={generateWave(ti * 3.7 + 1, 600, 44, true)} fill="none"
                                stroke={track.waveColor} strokeWidth="1.5" opacity="0.8" vectorEffect="non-scaling-stroke" />
                              <path d={generateWave(ti * 3.7 + 1, 600, 44, true).replace(/L/g, ' ')} fill="none"
                                stroke={track.waveColor} strokeWidth="0.5" opacity="0.3" vectorEffect="non-scaling-stroke" />
                            </svg>
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <span className="text-[10px] text-gray-300">No audio</span>
                            </div>
                          )}
                        </div>
                        {isRecording && track.id === 'host-a' && (
                          <div className="absolute top-1 right-2 flex items-center gap-1">
                            <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* RIGHT: AI Producer Chat */}
          <div className="flex flex-col bg-white flex-shrink-0 overflow-hidden" style={{ width: 280 }}>
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200 flex-shrink-0">
              <div className="flex items-center gap-1.5">
                <SparklesIcon className="w-4 h-4 text-violet-600" />
                <span className="text-sm font-bold text-gray-900">AI Producer</span>
                <div className={`w-1.5 h-1.5 rounded-full ml-1 ${ai.availability === 'available' ? 'bg-green-500' : ai.availability === 'checking' ? 'bg-yellow-400 animate-pulse' : 'bg-gray-400'}`} />
              </div>
              <div className="flex items-center gap-1">
                <button className="p-1 rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="Expand"><ExpandIcon className="w-3.5 h-3.5" /></button>
                <button className="p-1 rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="More"><MoreHorizontalIcon className="w-3.5 h-3.5" /></button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200 flex-shrink-0">
              {([
                { id: 'chat', label: 'Chat', icon: MessageSquareIcon },
                { id: 'assistant', label: 'Assistant', icon: SparklesIcon },
                { id: 'notes', label: 'Notes', icon: StickyNoteIcon },
              ] as { id: AITab; label: string; icon: React.ElementType }[]).map((tab) => (
                <button key={tab.id} onClick={() => setAiTab(tab.id)}
                  className={`flex items-center gap-1 px-3 py-2 text-xs font-medium flex-1 justify-center border-b-2 transition-colors ${aiTab === tab.id ? 'border-violet-600 text-violet-700 bg-violet-50' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}>
                  <tab.icon className="w-3 h-3" /> {tab.label}
                </button>
              ))}
            </div>

            {/* Chat Tab */}
            {aiTab === 'chat' && (
              <>
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  {ai.messages.length === 0 && !ai.streamingText && (
                    <div className="flex flex-col items-center justify-center h-full text-center py-8">
                      <div className="w-10 h-10 rounded-full bg-violet-100 flex items-center justify-center mb-3">
                        <SparklesIcon className="w-5 h-5 text-violet-600" />
                      </div>
                      <p className="text-sm font-semibold text-gray-900 mb-1">AI Producer</p>
                      <p className="text-xs text-gray-400 max-w-[180px]">Ask anything about your episode, script, or recording setup.</p>
                      <div className="mt-4 space-y-1.5 w-full">
                        {[
                          'Suggest an intro hook',
                          'Review my script',
                          'Fix audio issues',
                        ].map((s) => (
                          <button key={s} onClick={() => { setAiInput(s); }}
                            className="w-full text-left text-xs px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-violet-50 hover:text-violet-700 border border-gray-100 text-gray-600 transition-colors">
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {ai.messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      {msg.role === 'assistant' && (
                        <div className="w-5 h-5 rounded-full bg-violet-100 flex items-center justify-center mr-1.5 mt-0.5 flex-shrink-0">
                          <SparklesIcon className="w-3 h-3 text-violet-600" />
                        </div>
                      )}
                      <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${msg.role === 'user' ? 'bg-violet-600 text-white rounded-br-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'}`}>
                        {msg.content}
                      </div>
                    </div>
                  ))}
                  {ai.streamingText && (
                    <div className="flex justify-start">
                      <div className="w-5 h-5 rounded-full bg-violet-100 flex items-center justify-center mr-1.5 mt-0.5 flex-shrink-0">
                        <SparklesIcon className="w-3 h-3 text-violet-600" />
                      </div>
                      <div className="max-w-[85%] rounded-xl rounded-bl-sm px-3 py-2 text-xs leading-relaxed bg-gray-100 text-gray-800">
                        {ai.streamingText}<span className="animate-pulse">▌</span>
                      </div>
                    </div>
                  )}
                  {ai.isLoading && !ai.streamingText && (
                    <div className="flex items-center gap-1.5 text-gray-400">
                      <div className="w-5 h-5 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                        <LoaderIcon className="w-3 h-3 text-violet-600 animate-spin" />
                      </div>
                      <span className="text-xs">Thinking…</span>
                    </div>
                  )}
                  {ai.lastError && (
                    <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{ai.lastError}</div>
                  )}
                  <div ref={aiMessagesEndRef} />
                </div>
                {/* Chat input */}
                <div className="flex-shrink-0 border-t border-gray-200 p-2">
                  <div className="flex items-end gap-1.5 bg-gray-50 rounded-xl border border-gray-200 px-2.5 py-2">
                    <textarea
                      className="flex-1 bg-transparent text-xs text-gray-800 focus:outline-none resize-none leading-relaxed"
                      rows={2}
                      placeholder="Ask AI Producer…"
                      value={aiInput}
                      onChange={(e) => setAiInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAISend(); } }}
                    />
                    <button onClick={handleAISend} disabled={!aiInput.trim() || ai.isLoading}
                      className="w-7 h-7 rounded-lg bg-violet-600 text-white flex items-center justify-center hover:bg-violet-700 disabled:opacity-40 flex-shrink-0">
                      <SendIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[9px] text-gray-400 text-center mt-1.5">AI Producer uses local models when available</p>
                </div>
              </>
            )}

            {/* Assistant Tab */}
            {aiTab === 'assistant' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <p className="text-xs font-semibold text-gray-700 mb-3">Quick Actions</p>
                {[
                  { label: 'Generate episode intro', icon: SparklesIcon, action: () => ai.generateIntro(scriptTitle || 'Episode', user?.name) },
                  { label: 'Write episode outro', icon: FileOutputIcon, action: () => ai.generateOutro(scriptTitle || 'Episode') },
                  { label: 'Improve my script', icon: Wand2Icon, action: () => scriptText && ai.improveText(scriptText, 'Make it more engaging and conversational') },
                ].map((item) => (
                  <button key={item.label} onClick={item.action}
                    disabled={!ai.isAvailable || ai.isLoading}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 hover:bg-violet-50 hover:border-violet-200 border border-gray-100 text-xs font-medium text-gray-700 hover:text-violet-700 transition-colors disabled:opacity-40">
                    <item.icon className="w-3.5 h-3.5 text-violet-500" /> {item.label}
                  </button>
                ))}
                <div className="mt-4 pt-3 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-700 mb-2">Pre-Recording Checklist</p>
                  {[
                    { label: 'Microphone connected', done: !!deviceLabel },
                    { label: 'Episode selected', done: !!selectedEpisodeId },
                    { label: 'Script ready', done: scriptText.length > 50 },
                    { label: 'Input level healthy', done: meterPeak > 0.05 && meterPeak < 0.9 },
                  ].map((item, i) => (
                    <div key={i} className={`flex items-center gap-2 p-2 rounded-lg mb-1 ${item.done ? 'bg-green-50' : 'bg-gray-50'}`}>
                      {item.done
                        ? <CheckCircle2Icon className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
                        : <div className="w-3.5 h-3.5 rounded-full border-2 border-gray-300 flex-shrink-0" />}
                      <span className={`text-xs ${item.done ? 'text-green-700' : 'text-gray-500'}`}>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notes Tab */}
            {aiTab === 'notes' && (
              <div className="flex-1 flex flex-col p-3">
                <p className="text-xs font-semibold text-gray-700 mb-2">Session Notes</p>
                <textarea
                  className="flex-1 w-full p-2.5 border border-gray-200 rounded-lg text-xs text-gray-700 leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-violet-500"
                  placeholder="Jot down ideas, timestamps, reminders…"
                  value={aiNotes}
                  onChange={(e) => setAiNotes(e.target.value)}
                />
                <div className="mt-2 flex justify-end">
                  <button className="px-3 py-1.5 bg-violet-600 text-white rounded-lg text-xs font-medium hover:bg-violet-700">
                    Save Notes
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Transport Bar ───────────────────────────────────────── */}
        <div className="h-16 bg-gray-950 border-t border-gray-800 flex items-center px-4 gap-4 flex-shrink-0">
          {/* INPUT */}
          <div className="flex items-center gap-2 flex-shrink-0" style={{ width: 180 }}>
            <div className="flex flex-col items-center gap-0.5">
              <MicIcon className={`w-4 h-4 ${deviceLabel ? 'text-violet-400' : 'text-gray-600'}`} />
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[9px] text-gray-500 uppercase tracking-widest font-semibold">Input (Mic/Line)</span>
              <div className="flex gap-0.5 h-4 items-end">
                {displayMeterBars.map((v, i) => (
                  <div key={i} className="flex-1 rounded-sm transition-all duration-75"
                    style={{
                      backgroundColor: v > 0.01 ? (v > 0.8 ? '#ef4444' : v > 0.55 ? '#facc15' : '#22c55e') : '#1f2937',
                      height: `${Math.max(2, v * 16)}px`
                    }} />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <Volume2Icon className="w-2.5 h-2.5 text-gray-600" />
                <input type="range" min={0} max={100} value={inputVolume}
                  onChange={(e) => { setInputVolume(Number(e.target.value)); if (gainNodeRef.current) gainNodeRef.current.gain.value = Number(e.target.value) / 100; }}
                  className="flex-1 h-1 accent-violet-500 cursor-pointer" />
                <span className="text-[9px] text-gray-500 font-mono tabular-nums w-10">{peakDb} dB</span>
              </div>
            </div>
          </div>

          <div className="flex-1" />

          {/* Center transport controls */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={() => engineReady && daw.seekToStart()}
              className={`p-2 rounded-lg transition-colors ${engineReady ? 'text-gray-400 hover:bg-gray-800 hover:text-gray-200' : 'text-gray-700 cursor-default'}`}>
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" /></svg>
            </button>
            {/* REC */}
            {isRecording ? (
              <button onClick={handleStop}
                className="w-11 h-11 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-lg shadow-red-900/50 transition-colors">
                <div className="w-4 h-4 rounded-sm bg-white" />
              </button>
            ) : (
              <button onClick={handleRecord}
                className="w-11 h-11 rounded-full bg-gray-800 border-2 border-red-600 hover:bg-red-600/10 text-red-500 flex items-center justify-center shadow-lg transition-colors">
                <div className="w-4 h-4 rounded-full bg-red-500" />
              </button>
            )}
            {/* STOP */}
            <button onClick={handleStop}
              className={`w-10 h-10 rounded-full flex items-center justify-center shadow transition-colors ${engineReady || isRecording ? 'bg-gray-700 hover:bg-gray-600 text-gray-200' : 'bg-gray-800 text-gray-600 cursor-default'}`}>
              <SquareIcon className="w-4 h-4" />
            </button>
            {/* PLAY */}
            <button onClick={handlePlay}
              className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg transition-colors ${engineReady ? (daw.isPlaying ? 'bg-green-600 hover:bg-green-700 shadow-green-900/50' : 'bg-gray-800 border-2 border-green-600 hover:bg-green-600/10 text-green-500') : 'bg-gray-800 border-2 border-gray-700 text-gray-600 cursor-default'}`}>
              <PlayIcon className="w-4 h-4 ml-0.5" style={{ color: engineReady ? (daw.isPlaying ? 'white' : undefined) : undefined }} />
            </button>
            <button onClick={() => engineReady && daw.seekForward()}
              className={`p-2 rounded-lg transition-colors ${engineReady ? 'text-gray-400 hover:bg-gray-800 hover:text-gray-200' : 'text-gray-700 cursor-default'}`}>
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M18 6h-2v12h2zm-3.5 6L6 6v12z" /></svg>
            </button>
          </div>

          <div className="flex-1" />

          {/* OUTPUT */}
          <div className="flex items-center gap-2 flex-shrink-0" style={{ width: 180 }}>
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[9px] text-gray-500 uppercase tracking-widest font-semibold">Output (Monitor)</span>
              <div className="flex gap-0.5 h-4 items-end">
                {outputLevel.map((v, i) => (
                  <div key={i} className="flex-1 rounded-sm"
                    style={{
                      backgroundColor: (engineReady && daw.isPlaying) ? (v > 0.8 ? '#ef4444' : v > 0.55 ? '#facc15' : '#22c55e') : '#1f2937',
                      height: `${Math.max(2, v * 16)}px`,
                      opacity: (engineReady && daw.isPlaying) ? 1 : 0.3
                    }} />
                ))}
              </div>
              <div className="flex items-center gap-1.5 justify-end">
                <span className="text-[9px] text-gray-500 font-mono tabular-nums">{outputDb} dB</span>
                <Headphones className="w-3 h-3 text-gray-500" />
                <span className="text-[9px] text-gray-500 font-mono tabular-nums">-10.0 dB</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Draggable Mixer */}
      {showMixer && (
        <div
          className="fixed z-50 rounded-xl shadow-2xl overflow-hidden border border-gray-700 select-none"
          style={{ left: mixerPos.x, top: mixerPos.y, width: 456 }}
        >
          {/* Title bar — drag handle */}
          <div
            className="flex items-center justify-between px-4 py-2.5 bg-gray-900 cursor-move"
            onMouseDown={handleMixerDragStart}
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontalIcon className="w-3.5 h-3.5 text-violet-400" />
              <span className="text-xs font-bold text-gray-200 tracking-wider uppercase">Mixer</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-gray-400 font-medium">ON</span>
                <div className="w-7 h-3.5 rounded-full bg-violet-500 flex items-center justify-end pr-0.5 cursor-pointer">
                  <div className="w-2.5 h-2.5 rounded-full bg-white shadow" />
                </div>
              </div>
              <button
                onClick={() => setShowMixer(false)}
                className="text-gray-500 hover:text-gray-200 transition-colors"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Channel strips */}
          <div className="flex bg-gray-950 px-3 py-3 gap-1.5">
            {MIXER_CHANNELS.map((ch) => {
              const isMaster = ch.id === 'master';
              const fillH = Math.max(0, Math.min(1, (ch.db + 20) / 20));
              return (
                <div
                  key={ch.id}
                  className={`flex flex-col items-center gap-1.5 px-1.5 py-2 rounded-lg flex-shrink-0 ${isMaster ? 'border border-violet-700 bg-violet-950/50' : 'bg-gray-900'}`}
                  style={{ width: 62 }}
                >
                  <span className={`text-[9px] font-bold tracking-wider uppercase truncate w-full text-center ${isMaster ? 'text-violet-300' : 'text-gray-400'}`}>{ch.label}</span>
                  {!isMaster ? (
                    <div className="flex gap-0.5">
                      <button className="w-4 h-4 rounded bg-gray-700 text-[9px] font-bold text-gray-400 hover:bg-amber-500 hover:text-white transition-colors">M</button>
                      <button className="w-4 h-4 rounded bg-gray-700 text-[9px] font-bold text-gray-400 hover:bg-violet-500 hover:text-white transition-colors">S</button>
                    </div>
                  ) : (
                    <div className="h-4" />
                  )}
                  {/* Pan knob */}
                  <div className="w-8 h-8 rounded-full bg-gray-800 border border-gray-600 flex items-center justify-center cursor-pointer hover:border-violet-500 transition-colors">
                    <div className="w-5 h-5 rounded-full bg-gray-600 border border-gray-500 relative flex items-center justify-center">
                      <div
                        className="absolute w-0.5 h-2 bg-violet-400 rounded-full"
                        style={{
                          bottom: '50%',
                          left: '50%',
                          transformOrigin: '50% 100%',
                          transform: `translateX(-50%) rotate(${ch.pan * 1.5}deg)`,
                        }}
                      />
                    </div>
                  </div>
                  {/* Fader + meter row */}
                  <div className="flex gap-1 items-end mt-1" style={{ height: 72 }}>
                    {/* Segmented level meter */}
                    <div className="flex flex-col-reverse gap-px" style={{ height: 72, width: 7 }}>
                      {Array(14).fill(0).map((_, i) => {
                        const pct = i / 14;
                        const lit = pct < fillH;
                        const color = pct > 0.86 ? '#ef4444' : pct > 0.71 ? '#facc15' : '#22c55e';
                        return (
                          <div key={i} className="rounded-sm flex-1 transition-colors"
                            style={{ backgroundColor: lit ? color : '#1f2937' }} />
                        );
                      })}
                    </div>
                    {/* Fader track + thumb */}
                    <div className="relative flex flex-col items-center" style={{ height: 72, width: 16 }}>
                      <div className="absolute inset-x-1/2 -translate-x-1/2 w-1 rounded-full bg-gray-700 h-full" />
                      <div
                        className="absolute w-full h-3.5 rounded bg-gray-400 border border-gray-500 shadow-md cursor-ns-resize"
                        style={{ top: `${(1 - fillH) * 56}px` }}
                      />
                    </div>
                  </div>
                  <span className={`text-[9px] font-mono tabular-nums ${isMaster ? 'text-violet-300' : 'text-gray-500'}`}>
                    {ch.db.toFixed(1)} dB
                  </span>
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="px-4 py-1.5 bg-gray-900 text-center">
            <span className="text-[9px] text-gray-600 uppercase tracking-widest">Stereo Out</span>
          </div>
        </div>
      )}

      {/* Alerts */}
      {permissionError && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-red-600 text-white text-sm px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 z-50">
          <AlertCircleIcon className="w-4 h-4 flex-shrink-0" />
          <span>{permissionError}</span>
          <button onClick={() => setPermissionError('')}><XIcon className="w-4 h-4" /></button>
        </div>
      )}

      {/* Setup Dialog */}
      {isSetupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Audio Setup</h3>
              <button onClick={() => setIsSetupOpen(false)} className="text-gray-400 hover:text-gray-600"><XIcon className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              {permissionError && <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">{permissionError}</div>}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Audio Input Device</label>
                {displayDevices.length === 0 ? (
                  <p className="text-sm text-gray-500 py-2">No microphones detected. Make sure a microphone is connected.</p>
                ) : (
                  <select className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                    value={selectedDeviceId}
                    onChange={(e) => {
                      const d = displayDevices.find((dev) => dev.deviceId === e.target.value);
                      setSelectedDeviceId(e.target.value);
                      setDeviceLabel(d?.label || 'Microphone');
                    }}>
                    <option value="">Select a microphone…</option>
                    {displayDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${d.deviceId.slice(0, 8)}`}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <button className="text-sm font-medium text-violet-600 hover:text-violet-700" onClick={() => requestMic(selectedDeviceId || undefined)}>Test Microphone</button>
                <div className="flex gap-3">
                  <button onClick={() => setIsSetupOpen(false)} className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">Cancel</button>
                  <button onClick={() => {
                    if (!selectedDeviceId && displayDevices.length > 0) {
                      const first = displayDevices[0];
                      setSelectedDeviceId(first.deviceId);
                      setDeviceLabel(first.label || 'Default Microphone');
                    }
                    setIsSetupOpen(false);
                  }} className="px-4 py-2 bg-violet-600 text-white rounded-lg text-sm font-medium hover:bg-violet-700">Confirm</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
