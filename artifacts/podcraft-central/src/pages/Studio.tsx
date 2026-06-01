import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppLayout } from '../components/AppLayout';
import { useAuth } from '../store/AuthStore';
import { useStudio, StudioProvider } from '../studio/StudioContext';
import { ScriptPanel }      from '../studio/ScriptPanel';
import { RecorderPanel }    from '../studio/RecorderPanel';
import { AIProducerPanel }  from '../studio/AIProducerPanel';
import { TransportBar }     from '../studio/TransportBar';
import { MixerPanel }       from '../studio/MixerPanel';
import {
  CheckIcon, ChevronDownIcon, SlidersHorizontalIcon,
  RadioIcon,
} from 'lucide-react';
import { useOpenDAW } from '../hooks/useOpenDAW';

function formatTime(secs: number) {
  const m   = Math.floor(secs / 60).toString().padStart(2, '0');
  const s   = Math.floor(secs % 60).toString().padStart(2, '0');
  const ms  = Math.floor((secs % 1) * 10).toString();
  return `${m}:${s}.${ms}`;
}

function StudioTopBar() {
  const {
    isPlaying, isRecording, playheadPosition,
    inputDevices, selectedInputId, setSelectedInputId,
    mixerOpen, setMixerOpen,
    tracks,
  } = useStudio();
  const daw = useOpenDAW();

  const [deviceOpen, setDeviceOpen] = useState(false);
  const deviceRef = useRef<HTMLDivElement>(null);

  const armedCount = tracks.filter((t) => t.armed).length;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (deviceRef.current && !deviceRef.current.contains(e.target as Node)) setDeviceOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const onAirActive = isRecording;

  return (
    <div className="h-12 bg-white border-b border-gray-200 flex items-center px-4 gap-4 flex-shrink-0 z-10">
      {/* ON AIR */}
      <div
        className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all ${
          onAirActive
            ? 'bg-red-500 text-white animate-pulse'
            : 'bg-gray-100 text-gray-400'
        }`}
      >
        <RadioIcon className="w-3.5 h-3.5" />
        ON AIR
      </div>

      <div className="w-px h-6 bg-gray-200" />

      {/* Device selector */}
      <div className="relative" ref={deviceRef}>
        <button
          onClick={() => setDeviceOpen(!deviceOpen)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-md border border-gray-200"
        >
          {inputDevices.find((d) => d.deviceId === selectedInputId)?.label?.replace(/\s*\(.*\)/, '') || 'Default Mic'}
          <ChevronDownIcon className="w-3 h-3" />
        </button>
        {deviceOpen && (
          <div className="absolute left-0 top-full mt-1 w-64 bg-white border border-gray-200 rounded-lg shadow-xl py-1 z-50">
            {inputDevices.length === 0 ? (
              <div className="px-3 py-2 text-xs text-gray-400">No audio inputs found</div>
            ) : (
              inputDevices.map((d) => (
                <button
                  key={d.deviceId}
                  onClick={() => { setSelectedInputId(d.deviceId); setDeviceOpen(false); }}
                  className="w-full px-3 py-2 text-xs hover:bg-gray-50 text-left flex items-center justify-between text-gray-700"
                >
                  <span className="truncate">{d.label || `Mic ${d.deviceId.slice(0, 6)}`}</span>
                  {d.deviceId === selectedInputId && <CheckIcon className="w-3.5 h-3.5 text-violet-600 flex-shrink-0" />}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Timer */}
      <div className={`font-mono text-sm font-bold tabular-nums ${isRecording ? 'text-red-500' : isPlaying ? 'text-green-600' : 'text-gray-700'}`}>
        {formatTime(playheadPosition)}
      </div>

      <div className="w-px h-6 bg-gray-200" />

      {/* BPM from OpenDAW */}
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold text-gray-400">BPM</span>
        <span className="font-mono text-sm font-bold text-gray-700">{daw.bpm ?? 120}</span>
      </div>

      {/* Armed tracks indicator */}
      {armedCount > 0 && (
        <div className="flex items-center gap-1 px-2.5 py-1 bg-red-50 border border-red-200 rounded-full text-xs font-medium text-red-600">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
          {armedCount} armed
        </div>
      )}

      <div className="flex-1" />

      {/* Mixer toggle */}
      <button
        onClick={() => setMixerOpen(!mixerOpen)}
        className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
          mixerOpen
            ? 'bg-violet-600 text-white border-violet-600'
            : 'text-gray-600 border-gray-200 hover:bg-gray-50'
        }`}
      >
        <SlidersHorizontalIcon className="w-3.5 h-3.5" />
        Mixer
      </button>
    </div>
  );
}

function StudioWorkspace() {
  const { mixerOpen, setMixerOpen } = useStudio();

  const [scriptHeight, setScriptHeight] = useState(280);
  const [aiWidth,      setAiWidth]      = useState(340);
  const [aiCollapsed,  setAiCollapsed]  = useState(false);

  // Vertical resize (Script <-> Recorder)
  const scriptDragRef = useRef<{ active: boolean; startY: number; startH: number }>({
    active: false, startY: 0, startH: 0,
  });
  const handleScriptResizeDown = (e: React.PointerEvent) => {
    e.preventDefault();
    scriptDragRef.current = { active: true, startY: e.clientY, startH: scriptHeight };
  };
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!scriptDragRef.current.active) return;
      const delta = e.clientY - scriptDragRef.current.startY;
      setScriptHeight(Math.max(140, Math.min(600, scriptDragRef.current.startH + delta)));
    };
    const onUp = () => { scriptDragRef.current.active = false; };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup',   onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup',   onUp);
    };
  }, []);

  // Horizontal resize (AI panel)
  const aiDragRef = useRef<{ active: boolean; startX: number; startW: number }>({
    active: false, startX: 0, startW: 0,
  });
  const handleAiResizeDown = (e: React.PointerEvent) => {
    e.preventDefault();
    aiDragRef.current = { active: true, startX: e.clientX, startW: aiWidth };
  };
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!aiDragRef.current.active) return;
      const delta = aiDragRef.current.startX - e.clientX;
      setAiWidth(Math.max(260, Math.min(560, aiDragRef.current.startW + delta)));
    };
    const onUp = () => { aiDragRef.current.active = false; };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup',   onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup',   onUp);
    };
  }, []);

  const toggleAiCollapsed = useCallback(() => setAiCollapsed((c) => !c), []);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <StudioTopBar />

      {/* Main workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Center column */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto p-3 gap-0 bg-gray-50">
          <ScriptPanel height={scriptHeight} />

          {/* Vertical resize handle */}
          <div
            onPointerDown={handleScriptResizeDown}
            className="h-2.5 flex items-center justify-center cursor-row-resize group flex-shrink-0"
            style={{ touchAction: 'none' }}
          >
            <div className="w-16 h-1 bg-gray-300 rounded-full group-hover:bg-violet-400 transition-colors" />
          </div>

          <RecorderPanel />
        </div>

        {/* AI panel resize handle */}
        {!aiCollapsed && (
          <div
            onPointerDown={handleAiResizeDown}
            className="w-1.5 cursor-col-resize bg-transparent hover:bg-violet-300 transition-colors flex-shrink-0"
            style={{ touchAction: 'none' }}
          />
        )}

        <AIProducerPanel
          width={aiWidth}
          collapsed={aiCollapsed}
          onToggleCollapsed={toggleAiCollapsed}
        />
      </div>

      <TransportBar />

      {/* Floating Mixer */}
      <MixerPanel />

      {/* Open Mixer FAB (only when mixer closed) */}
      {!mixerOpen && (
        <button
          onClick={() => setMixerOpen(true)}
          className="fixed bottom-28 right-6 z-[90] flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white px-4 py-3 rounded-full shadow-xl shadow-violet-600/30 transition-all hover:scale-105"
          title="Open Mixer"
        >
          <SlidersHorizontalIcon className="w-5 h-5" />
          <span className="text-sm font-semibold">Open Mixer</span>
        </button>
      )}
    </div>
  );
}

export function Studio() {
  return (
    <AppLayout title="Studio" noPad>
      <StudioProvider>
        <StudioWorkspace />
      </StudioProvider>
    </AppLayout>
  );
}
