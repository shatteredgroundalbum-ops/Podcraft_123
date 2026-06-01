import React, { useEffect, useState, useRef } from 'react';
import {
  MicIcon, Music2Icon, Volume2Icon, PlusIcon, Settings2Icon,
  ChevronDownIcon, ScissorsIcon, CopyIcon, ClipboardIcon,
  Trash2Icon, MoreHorizontalIcon,
} from 'lucide-react';
import { useStudio, type TrackType, type Track, type AudioClip } from './StudioContext';

export function RecorderPanel() {
  const {
    tracks, addTrack, updateTrack, deleteTrack,
    playheadPosition, setPlayheadPosition,
    zoom, setZoom,
  } = useStudio();

  const timelineRef  = useRef<HTMLDivElement>(null);
  const [editToolsOpen, setEditToolsOpen] = useState(false);
  const [addTrackOpen, setAddTrackOpen]   = useState(false);
  const [markers, setMarkers]             = useState<{ id: string; time: number }[]>([]);

  const editRef = useRef<HTMLDivElement>(null);
  const addRef  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (editRef.current && !editRef.current.contains(e.target as Node)) setEditToolsOpen(false);
      if (addRef.current  && !addRef.current.contains(e.target as Node))  setAddTrackOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left + timelineRef.current.scrollLeft;
    setPlayheadPosition(Math.max(0, x / zoom));
  };

  const addMarker = () => {
    setMarkers([...markers, { id: Math.random().toString(36).substr(2, 9), time: playheadPosition }]);
  };

  const handleAddTrack = (type: TrackType) => {
    addTrack(type);
    setAddTrackOpen(false);
  };

  const renderRuler = () => {
    const duration = Math.max(300, playheadPosition + 60);
    const items = [];
    for (let i = 0; i <= duration; i += 5) {
      const x = i * zoom;
      const isMajor = i % 15 === 0;
      items.push(
        <div key={i} className="absolute top-0 bottom-0 border-l border-gray-200" style={{ left: x }}>
          {isMajor && (
            <span className="absolute top-1 left-1 text-[10px] text-gray-400 font-mono select-none">
              {Math.floor(i / 60).toString().padStart(2, '0')}:{(i % 60).toString().padStart(2, '0')}
            </span>
          )}
        </div>
      );
    }
    return items;
  };

  const canAddMore = tracks.length < 32;

  const editTools = [
    { icon: ScissorsIcon,  label: 'Cut',              shortcut: '⌘X' },
    { icon: CopyIcon,      label: 'Copy',             shortcut: '⌘C' },
    { icon: ClipboardIcon, label: 'Paste',            shortcut: '⌘V' },
    { icon: Settings2Icon, label: 'Split at Playhead', shortcut: 'S' },
    { icon: Volume2Icon,   label: 'Fade In' },
    { icon: Volume2Icon,   label: 'Fade Out' },
    { icon: Trash2Icon,    label: 'Delete',           shortcut: 'Del', danger: true },
  ];

  return (
    <div className="flex-1 min-h-[280px] flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 bg-white z-10 flex-shrink-0 gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <MicIcon className="w-4 h-4 text-violet-600" />
          <h2 className="font-semibold text-gray-900 text-sm">Recorder</h2>
          <span className="text-[10px] font-medium text-gray-400">{tracks.length}/32 tracks</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Edit Tools */}
          <div className="relative" ref={editRef}>
            <button
              onClick={() => setEditToolsOpen(!editToolsOpen)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-md border border-gray-200"
            >
              <Settings2Icon className="w-3.5 h-3.5" /> Edit Tools <ChevronDownIcon className="w-3 h-3" />
            </button>
            {editToolsOpen && (
              <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-xl py-1 z-50">
                {editTools.map((tool, i) => (
                  <button
                    key={i}
                    onClick={() => setEditToolsOpen(false)}
                    className={`w-full px-3 py-2 text-xs hover:bg-gray-50 flex items-center justify-between gap-2 ${tool.danger ? 'text-red-600' : 'text-gray-700'}`}
                  >
                    <span className="flex items-center gap-2">
                      <tool.icon className="w-3.5 h-3.5" />
                      {tool.label}
                    </span>
                    {tool.shortcut && <span className="text-[10px] text-gray-400 font-mono">{tool.shortcut}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={addMarker}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-violet-600 bg-violet-50 hover:bg-violet-100 rounded-md"
          >
            <PlusIcon className="w-3.5 h-3.5" /> Marker
          </button>

          {/* Add Track */}
          <div className="relative" ref={addRef}>
            <button
              disabled={!canAddMore}
              onClick={() => setAddTrackOpen(!addTrackOpen)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-md shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PlusIcon className="w-3.5 h-3.5" /> Add Track
            </button>
            {addTrackOpen && canAddMore && (
              <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-xl py-1 z-50">
                <button onClick={() => handleAddTrack('mic')}   className="w-full px-3 py-2 text-xs hover:bg-gray-50 flex items-center gap-2 text-gray-700"><MicIcon    className="w-3.5 h-3.5 text-violet-600" /> Microphone Track</button>
                <button onClick={() => handleAddTrack('music')} className="w-full px-3 py-2 text-xs hover:bg-gray-50 flex items-center gap-2 text-gray-700"><Music2Icon  className="w-3.5 h-3.5 text-green-600"  /> Music Track</button>
                <button onClick={() => handleAddTrack('sfx')}   className="w-full px-3 py-2 text-xs hover:bg-gray-50 flex items-center gap-2 text-gray-700"><Volume2Icon className="w-3.5 h-3.5 text-red-600"    /> SFX Track</button>
              </div>
            )}
          </div>

          {/* Zoom */}
          <div className="flex items-center gap-1.5 ml-1">
            <span className="text-gray-400 text-sm select-none">-</span>
            <input
              type="range" min="10" max="200" value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-20 accent-violet-600"
            />
            <span className="text-gray-400 text-sm select-none">+</span>
          </div>
        </div>
      </div>

      {/* Timeline & Tracks */}
      <div className="flex-1 flex overflow-hidden relative min-h-0">
        {/* Track Headers */}
        <div className="w-[240px] flex-shrink-0 border-r border-gray-200 bg-white z-20 overflow-y-auto">
          <div className="h-8 border-b border-gray-100 bg-gray-50 sticky top-0" />
          {tracks.map((track) => (
            <TrackHeader key={track.id} track={track} updateTrack={updateTrack} deleteTrack={deleteTrack} />
          ))}
          <div className="p-3">
            <button
              onClick={() => addTrack('mic')}
              disabled={!canAddMore}
              className="w-full py-2 border-2 border-dashed border-gray-200 rounded-lg text-xs font-medium text-gray-500 hover:border-violet-300 hover:text-violet-600 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <PlusIcon className="w-3.5 h-3.5" /> Add Track
            </button>
          </div>
        </div>

        {/* Scrollable Timeline */}
        <div ref={timelineRef} className="flex-1 overflow-auto relative bg-gray-50">
          {/* Ruler */}
          <div className="h-8 border-b border-gray-200 bg-white sticky top-0 z-10">
            <div
              className="relative h-full"
              style={{ width: Math.max(3000, (playheadPosition + 60) * zoom) }}
            >
              {renderRuler()}
              {markers.map((m) => (
                <div
                  key={m.id}
                  className="absolute top-0 bottom-0 w-px bg-amber-500"
                  style={{ left: m.time * zoom }}
                >
                  <div className="absolute -top-1 -left-1.5 w-3 h-3 bg-amber-500 rotate-45" />
                </div>
              ))}
            </div>
          </div>

          {/* Track Lanes */}
          <div
            className="relative"
            style={{ width: Math.max(3000, (playheadPosition + 60) * zoom) }}
          >
            {tracks.map((track) => (
              <div key={track.id} className="h-[88px] border-b border-gray-200 relative group hover:bg-gray-100/30 transition-colors">
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundImage: 'linear-gradient(90deg, transparent 99%, rgba(0,0,0,0.04) 100%)',
                    backgroundSize: `${zoom}px 100%`,
                  }}
                />
                {track.clips.map((clip: AudioClip) => (
                  <div
                    key={clip.id}
                    className="absolute top-2 bottom-2 rounded-md border border-black/10 shadow-sm overflow-hidden cursor-move"
                    style={{ left: clip.startTime * zoom, width: clip.duration * zoom, backgroundColor: track.color }}
                  >
                    <WaveformCanvas buffer={clip.buffer} color="rgba(255,255,255,0.85)" />
                  </div>
                ))}
              </div>
            ))}

            {/* Playhead */}
            <div
              className="absolute top-0 bottom-0 w-px bg-red-500 z-30 pointer-events-none"
              style={{ left: playheadPosition * zoom }}
            >
              <div className="absolute -top-3 -left-1.5 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-red-500" />
            </div>
          </div>

          {/* Click-to-seek overlay */}
          <div className="absolute top-0 left-0 right-0 bottom-0 z-20 cursor-text" onClick={handleTimelineClick} />
        </div>
      </div>
    </div>
  );
}

function TrackHeader({
  track, updateTrack, deleteTrack,
}: {
  track: Track;
  updateTrack: (id: string, updates: Partial<Track>) => void;
  deleteTrack: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const Icon = track.type === 'mic' ? MicIcon : track.type === 'music' ? Music2Icon : Volume2Icon;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div className="h-[88px] border-b border-gray-200 p-3 flex flex-col justify-between bg-white group relative">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: track.color }} />
          <input
            type="text"
            value={track.name}
            onChange={(e) => updateTrack(track.id, { name: e.target.value })}
            className="text-xs font-semibold text-gray-900 bg-transparent border-none focus:outline-none focus:ring-1 focus:ring-violet-500 rounded px-1 w-28"
          />
        </div>
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="text-gray-400 hover:text-gray-600 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreHorizontalIcon className="w-3.5 h-3.5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-gray-200 rounded-lg shadow-xl py-1 z-50">
              <button
                onClick={() => { updateTrack(track.id, { armed: !track.armed }); setMenuOpen(false); }}
                className="w-full px-3 py-2 text-xs hover:bg-gray-50 text-gray-700 text-left"
              >
                {track.armed ? 'Disarm' : 'Arm for Record'}
              </button>
              <button
                onClick={() => { deleteTrack(track.id); setMenuOpen(false); }}
                className="w-full px-3 py-2 text-xs hover:bg-red-50 text-red-600 flex items-center gap-2 text-left"
              >
                <Trash2Icon className="w-3 h-3" /> Delete Track
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex bg-gray-100 rounded p-0.5">
          <button
            onClick={() => updateTrack(track.id, { muted: !track.muted })}
            className={`w-6 h-6 rounded text-[10px] font-bold flex items-center justify-center transition-colors ${track.muted ? 'bg-red-500 text-white' : 'text-gray-600 hover:bg-gray-200'}`}
          >M</button>
          <button
            onClick={() => updateTrack(track.id, { soloed: !track.soloed })}
            className={`w-6 h-6 rounded text-[10px] font-bold flex items-center justify-center transition-colors ${track.soloed ? 'bg-yellow-400 text-white' : 'text-gray-600 hover:bg-gray-200'}`}
          >S</button>
        </div>

        <div className="flex-1 flex items-center gap-1.5">
          <Volume2Icon className="w-3 h-3 text-gray-400 flex-shrink-0" />
          <input
            type="range" min="0" max="1.5" step="0.01" value={track.volume}
            onChange={(e) => updateTrack(track.id, { volume: parseFloat(e.target.value) })}
            className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            style={{ accentColor: track.color }}
          />
        </div>

        {track.type === 'mic' && (
          <button
            onClick={() => updateTrack(track.id, { armed: !track.armed })}
            title={track.armed ? 'Armed for record' : 'Arm for record'}
            className={`w-3 h-3 rounded-full border-2 transition-colors flex-shrink-0 ${track.armed ? 'bg-red-500 border-red-500' : 'border-gray-300 hover:border-red-400'}`}
          />
        )}
      </div>
    </div>
  );
}

function WaveformCanvas({ buffer, color }: { buffer: AudioBuffer; color: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !buffer) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const data = buffer.getChannelData(0);
    const step = Math.ceil(data.length / canvas.width);
    const amp  = canvas.height / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    for (let i = 0; i < canvas.width; i++) {
      let min = 1.0, max = -1.0;
      for (let j = 0; j < step; j++) {
        const datum = data[i * step + j];
        if (datum < min) min = datum;
        if (datum > max) max = datum;
      }
      ctx.fillRect(i, (1 + min) * amp, 1, Math.max(1, (max - min) * amp));
    }
  }, [buffer, color]);

  return (
    <canvas ref={canvasRef} className="w-full h-full opacity-90" width={1000} height={100} />
  );
}
