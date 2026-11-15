import React, { useRef, useState, useEffect, useCallback } from 'react';
import { GameEngine } from '../game/physics';
import { TeamId } from '../types/game';
import { Zap, Gamepad2, Disc3, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface TouchControlsProps {
  engine: GameEngine | null;
  isRedAi: boolean;
  isBlueAi: boolean;
}

type ControlType = 'joystick' | 'dpad';
type DirectionKey = 'up' | 'down' | 'left' | 'right';

// ----------------------------------------------------
// VIRTUAL JOYSTICK COMPONENT (Pointer-ID Isolated)
// ----------------------------------------------------
interface VirtualJoystickProps {
  team: TeamId;
  engine: GameEngine;
  label: string;
}

const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ team, engine, label }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [isActive, setIsActive] = useState(false);

  // Strictly track the single pointer controlling this joystick so another finger tapping Shoot NEVER resets it
  const activePointerIdRef = useRef<number | null>(null);

  const resetJoystick = useCallback(() => {
    activePointerIdRef.current = null;
    setIsActive(false);
    setKnobPos({ x: 0, y: 0 });
    if (team === 'red') {
      engine.touchRed.x = 0;
      engine.touchRed.y = 0;
    } else {
      engine.touchBlue.x = 0;
      engine.touchBlue.y = 0;
    }
  }, [team, engine]);

  const updateCoordinates = useCallback(
    (clientX: number, clientY: number) => {
      if (!baseRef.current) return;
      const rect = baseRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const rawDx = clientX - centerX;
      const rawDy = clientY - centerY;
      const dist = Math.hypot(rawDx, rawDy);
      const maxR = rect.width * 0.44;

      if (dist < 4) {
        setKnobPos({ x: 0, y: 0 });
        if (team === 'red') {
          engine.touchRed.x = 0;
          engine.touchRed.y = 0;
        } else {
          engine.touchBlue.x = 0;
          engine.touchBlue.y = 0;
        }
        return;
      }

      const nx = rawDx / dist;
      const ny = rawDy / dist;

      const clampedDist = Math.min(dist, maxR);
      setKnobPos({ x: nx * clampedDist, y: ny * clampedDist });

      const power = Math.min(1, dist / maxR);
      const outputX = Math.max(-1, Math.min(1, nx * power));
      const outputY = Math.max(-1, Math.min(1, ny * power));

      if (team === 'red') {
        engine.touchRed.x = outputX;
        engine.touchRed.y = outputY;
      } else {
        engine.touchBlue.x = outputX;
        engine.touchBlue.y = outputY;
      }
    },
    [team, engine]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Ignore additional fingers landing inside the joystick while one finger already holds it
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    activePointerIdRef.current = e.pointerId;
    setIsActive(true);
    updateCoordinates(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === null || e.pointerId !== activePointerIdRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    updateCoordinates(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === null || e.pointerId !== activePointerIdRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    resetJoystick();
  };

  // Pointer-ID-filtered global fallback in case pointerup fires outside element
  useEffect(() => {
    if (!isActive) return;

    const onGlobalPointerEnd = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId === activePointerIdRef.current) {
        resetJoystick();
      }
    };

    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);

    return () => {
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
    };
  }, [isActive, resetJoystick]);

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onContextMenu={(e) => e.preventDefault()}
      className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full relative touch-none select-none flex items-center justify-center transition-colors bg-[#0a0a0a]/85 border ${
        isActive ? 'border-zinc-400' : 'border-zinc-800'
      }`}
      style={{ touchAction: 'none' }}
    >
      {/* Directional markers */}
      <div className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-white/15 pointer-events-none" />
      <div className="absolute bottom-1.5 w-1.5 h-1.5 rounded-full bg-white/15 pointer-events-none" />
      <div className="absolute left-1.5 w-1.5 h-1.5 rounded-full bg-white/15 pointer-events-none" />
      <div className="absolute right-1.5 w-1.5 h-1.5 rounded-full bg-white/15 pointer-events-none" />

      {/* Center resting ring */}
      <div className="w-10 h-10 rounded-full border border-zinc-800 pointer-events-none flex items-center justify-center">
        <span className="text-[9px] font-mono font-medium text-[#888888] tracking-widest">{label}</span>
      </div>

      {/* Floating movable joystick knob */}
      <div
        className={`w-12 h-12 rounded-full absolute pointer-events-none shadow-lg flex items-center justify-center border bg-[#1a1a1a] border-zinc-500 text-white ${
          isActive ? 'scale-105 bg-white text-[#0a0a0a] border-white' : 'transition-transform duration-100 ease-out'
        }`}
        style={{
          transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0)`,
        }}
      >
        <div className={`w-3 h-3 rounded-full ${isActive ? 'bg-[#0a0a0a]/60' : 'bg-white/40'}`} />
      </div>
    </div>
  );
};

// ----------------------------------------------------
// D-PAD COMPONENT (Pointer-ID Isolated)
// ----------------------------------------------------
interface DPadProps {
  team: TeamId;
  engine: GameEngine;
}

const DPad: React.FC<DPadProps> = ({ team, engine }) => {
  // Map of pointerId -> held direction so releasing Shoot never cancels D-Pad
  const activePointersRef = useRef<Map<number, DirectionKey>>(new Map());

  const syncDPad = useCallback(() => {
    let up = false;
    let down = false;
    let left = false;
    let right = false;

    activePointersRef.current.forEach((dir) => {
      if (dir === 'up') up = true;
      if (dir === 'down') down = true;
      if (dir === 'left') left = true;
      if (dir === 'right') right = true;
    });

    const dx = (right ? 1 : 0) - (left ? 1 : 0);
    const dy = (down ? 1 : 0) - (up ? 1 : 0);

    if (team === 'red') {
      engine.touchRed.x = dx;
      engine.touchRed.y = dy;
    } else {
      engine.touchBlue.x = dx;
      engine.touchBlue.y = dy;
    }
  }, [team, engine]);

  useEffect(() => {
    const onGlobalPointerEnd = (e: PointerEvent) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.delete(e.pointerId);
        syncDPad();
      }
    };

    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);
    return () => {
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
    };
  }, [syncDPad]);

  const baseBtnClass =
    'w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center font-medium text-white select-none touch-none active:scale-90 transition-all border bg-[#111111] border-zinc-800 active:bg-white active:text-[#0a0a0a]';

  const makeHandlers = (dir: DirectionKey) => ({
    type: 'button' as const,
    tabIndex: -1,
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      activePointersRef.current.set(e.pointerId, dir);
      syncDPad();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.delete(e.pointerId);
        syncDPad();
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.delete(e.pointerId);
        syncDPad();
      }
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <div
      className="w-28 h-28 sm:w-32 sm:h-32 relative flex items-center justify-center bg-[#0a0a0a]/85 rounded-full border border-zinc-800 p-1 touch-none select-none"
      style={{ touchAction: 'none' }}
    >
      <button {...makeHandlers('up')} className={`absolute top-1 ${baseBtnClass}`}>
        <ChevronUp size={18} />
      </button>
      <button {...makeHandlers('down')} className={`absolute bottom-1 ${baseBtnClass}`}>
        <ChevronDown size={18} />
      </button>
      <button {...makeHandlers('left')} className={`absolute left-1 ${baseBtnClass}`}>
        <ChevronLeft size={18} />
      </button>
      <button {...makeHandlers('right')} className={`absolute right-1 ${baseBtnClass}`}>
        <ChevronRight size={18} />
      </button>
      <div className="w-5 h-5 rounded-full bg-white/5 flex items-center justify-center pointer-events-none">
        <div className="w-1.5 h-1.5 rounded-full bg-white/30" />
      </div>
    </div>
  );
};

// ----------------------------------------------------
// KICK BUTTON COMPONENT (Pointer-ID Isolated + 3-Tap Super Shot)
// ----------------------------------------------------
interface KickButtonProps {
  team: TeamId;
  engine: GameEngine;
  keyLabel: string;
  large?: boolean;
}

const KickButton: React.FC<KickButtonProps> = ({ team, engine, keyLabel, large = false }) => {
  const [isPressed, setIsPressed] = useState(false);
  const activePointerIdsRef = useRef<Set<number>>(new Set());

  const releasePointer = useCallback(
    (pointerId: number) => {
      if (!activePointerIdsRef.current.has(pointerId)) return;
      activePointerIdsRef.current.delete(pointerId);
      if (activePointerIdsRef.current.size === 0) {
        setIsPressed(false);
        engine.releaseTouchKick(team);
      }
    },
    [team, engine]
  );

  // Pointer-ID-filtered global listener prevents stuck kick without disturbing joystick finger
  useEffect(() => {
    if (!isPressed) return;

    const onGlobalPointerEnd = (e: PointerEvent) => {
      releasePointer(e.pointerId);
    };

    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);

    return () => {
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
    };
  }, [isPressed, releasePointer]);

  return (
    <button
      type="button"
      tabIndex={-1}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        activePointerIdsRef.current.add(e.pointerId);
        setIsPressed(true);
        engine.triggerTouchKick(team);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        releasePointer(e.pointerId);
      }}
      onPointerCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        releasePointer(e.pointerId);
      }}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`${
        large ? 'w-20 h-20 sm:w-24 sm:h-24 rounded-2xl' : 'w-16 h-16 sm:w-20 sm:h-20 rounded-xl'
      } select-none touch-none flex flex-col items-center justify-center border transition-transform shadow-lg ${
        isPressed
          ? 'scale-95 bg-white text-[#0a0a0a] border-white'
          : 'bg-[#111111]/95 text-white border-zinc-700 hover:bg-zinc-900'
      }`}
    >
      <div className="flex items-center gap-1 pointer-events-none">
        <Zap size={large ? 16 : 13} />
        <span className={`font-semibold tracking-tight ${large ? 'text-base' : 'text-sm'}`}>ŞUT</span>
      </div>
      <span
        className={`text-[9px] font-mono uppercase mt-0.5 pointer-events-none ${
          isPressed ? 'text-[#0a0a0a]/70' : 'text-[#888888]'
        }`}
      >
        {keyLabel}
      </span>
    </button>
  );
};

// ----------------------------------------------------
// MAIN TOUCH CONTROLS OVERLAY
// ----------------------------------------------------
export const TouchControls: React.FC<TouchControlsProps> = ({ engine, isRedAi, isBlueAi }) => {
  const [controlType, setControlType] = useState<ControlType>('joystick');

  if (!engine) return null;

  const isSoloRed = !isRedAi && isBlueAi;
  const isSoloBlue = isRedAi && !isBlueAi;
  const isSingleTouchPlayer = isSoloRed || isSoloBlue;
  const soloTeam: TeamId = isSoloBlue ? 'blue' : 'red';

  // Single-player / Online room: Joystick strictly on Bottom-Left, ŞUT button strictly on Bottom-Right
  if (isSingleTouchPlayer) {
    return (
      <div className="absolute inset-x-0 bottom-4 px-4 sm:px-8 z-20 pointer-events-none flex justify-between items-end select-none">
        {/* Movement pad on bottom-left */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          {controlType === 'joystick' ? (
            <VirtualJoystick team={soloTeam} engine={engine} label="YÖN" />
          ) : (
            <DPad team={soloTeam} engine={engine} />
          )}
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setControlType((prev) => (prev === 'joystick' ? 'dpad' : 'joystick'))}
            className="px-2.5 py-1 rounded-md bg-[#111111]/90 text-[10px] font-mono text-[#888888] hover:text-white border border-zinc-800 flex items-center gap-1 transition-colors"
          >
            {controlType === 'joystick' ? <Disc3 size={11} /> : <Gamepad2 size={11} />}
            <span>{controlType === 'joystick' ? 'Joystick' : 'D-Pad'}</span>
          </button>
        </div>

        {/* Shoot button placed on the far right side */}
        <div className="pointer-events-auto pb-5 pr-1 sm:pr-2">
          <KickButton team={soloTeam} engine={engine} keyLabel="Boşluk" large />
        </div>
      </div>
    );
  }

  // Local 2-player touch mode: generous separation between joystick and kick button on both sides
  return (
    <div className="absolute inset-x-0 bottom-3 px-3 sm:px-6 z-20 pointer-events-none flex justify-between items-end select-none">
      {/* RED PLAYER CONTROLS (Left side) */}
      {!isRedAi ? (
        <div className="pointer-events-auto flex items-end gap-6 sm:gap-10">
          <div className="flex flex-col items-center gap-1.5">
            {controlType === 'joystick' ? (
              <VirtualJoystick team="red" engine={engine} label="EV" />
            ) : (
              <DPad team="red" engine={engine} />
            )}
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setControlType((prev) => (prev === 'joystick' ? 'dpad' : 'joystick'))}
              className="px-2.5 py-1 rounded-md bg-[#111111]/90 text-[10px] font-mono text-[#888888] hover:text-white border border-zinc-800 flex items-center gap-1 transition-colors"
            >
              {controlType === 'joystick' ? <Disc3 size={11} /> : <Gamepad2 size={11} />}
              <span>{controlType === 'joystick' ? 'Joystick' : 'D-Pad'}</span>
            </button>
          </div>

          <div className="pb-4">
            <KickButton team="red" engine={engine} keyLabel="Boşluk" />
          </div>
        </div>
      ) : (
        <div />
      )}

      {/* BLUE PLAYER CONTROLS (Right side) */}
      {!isBlueAi && (
        <div className="pointer-events-auto flex items-end gap-6 sm:gap-10">
          <div className="pb-4">
            <KickButton team="blue" engine={engine} keyLabel="P Tuşu" />
          </div>

          <div className="flex flex-col items-center gap-1.5">
            {controlType === 'joystick' ? (
              <VirtualJoystick team="blue" engine={engine} label="DEP" />
            ) : (
              <DPad team="blue" engine={engine} />
            )}
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setControlType((prev) => (prev === 'joystick' ? 'dpad' : 'joystick'))}
              className="px-2.5 py-1 rounded-md bg-[#111111]/90 text-[10px] font-mono text-[#888888] hover:text-white border border-zinc-800 flex items-center gap-1 transition-colors"
            >
              {controlType === 'joystick' ? <Disc3 size={11} /> : <Gamepad2 size={11} />}
              <span>{controlType === 'joystick' ? 'Joystick' : 'D-Pad'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
