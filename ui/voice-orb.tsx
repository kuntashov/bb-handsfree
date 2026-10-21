import React, { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { VoiceControls, useVoiceStatus } from "./voice-controls";
import { MicIcon, WaveformIcon } from "./voice-chrome";
import { ORB_POSITION_KEY, controlsRect, orbRect, parseOrbPosition, positionFromPoint, type OrbPosition } from "./voice-orb-position";

export function VoiceOrb() {
  const { state, micSuspended, label, active, muted } = useVoiceStatus();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(() => {
    try { return parseOrbPosition(window.localStorage.getItem(ORB_POSITION_KEY)); }
    catch { return parseOrbPosition(null); }
  });
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const gesture = useRef<{ id: number; startX: number; startY: number; x: number; y: number; origin: OrbPosition; dragged: boolean } | null>(null);
  const suppressClick = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState(144);
  const panelId = useId();
  const rect = orbRect(position, viewport);
  const panelRect = controlsRect(rect, viewport, contentHeight);

  useLayoutEffect(() => {
    const content = panel.current?.firstElementChild;
    if (!open || !content) return;
    const measure = () => {
      const height = content.getBoundingClientRect().height;
      if (height > 0) setContentHeight(height);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(content);
    return () => observer?.disconnect();
  }, [open, label, panelRect.width]);

  const release = () => {
    const id = gesture.current?.id;
    gesture.current = null;
    if (id !== undefined && trigger.current?.hasPointerCapture(id)) trigger.current.releasePointerCapture(id);
  };
  const cancel = () => {
    if (!gesture.current) return;
    setPosition(gesture.current.origin);
    suppressClick.current = true;
    release();
  };
  const move = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = gesture.current;
    if (!drag || event.pointerId !== drag.id) return null;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6) drag.dragged = true;
    if (!drag.dragged) return null;
    const next = positionFromPoint({ x: drag.x + event.clientX - drag.startX, y: drag.y + event.clientY - drag.startY }, viewport);
    setPosition(next);
    return next;
  };

  useEffect(() => {
    const element = trigger.current;
    return () => {
      const id = gesture.current?.id;
      gesture.current = null;
      if (id !== undefined && element?.hasPointerCapture(id)) element.releasePointerCapture(id);
    };
  }, []);

  useEffect(() => {
    const resize = () => {
      if (gesture.current) {
        setPosition(gesture.current.origin);
        suppressClick.current = true;
        release();
      }
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof window.Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="handsfree-orb-overlay">
      <button
        ref={trigger}
        type="button"
        className="handsfree-orb"
        data-state={state}
        data-active={active}
        aria-label={`Handsfree: ${label}. ${open ? "Hide" : "Show"} voice controls`}
        title={`Handsfree · ${label}`}
        aria-expanded={open}
        aria-controls={panelId}
        style={{ left: rect.x, top: rect.y, width: rect.size, height: rect.size }}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary || gesture.current) return;
          suppressClick.current = false;
          gesture.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: rect.x, y: rect.y, origin: position, dragged: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={event => {
          if (event.pointerId !== gesture.current?.id) return;
          const next = move(event);
          suppressClick.current = gesture.current.dragged;
          release();
          if (next) {
            try { window.localStorage.setItem(ORB_POSITION_KEY, JSON.stringify(next)); }
            catch {}
          }
        }}
        onPointerCancel={event => { if (event.pointerId === gesture.current?.id) cancel(); }}
        onLostPointerCapture={event => { if (event.pointerId === gesture.current?.id) cancel(); }}
        onClick={event => {
          if (event.detail !== 0 && suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          setOpen(value => !value);
        }}
      >
        <span className="handsfree-orb-sphere" aria-hidden="true" />
        <span className="handsfree-orb-symbol" aria-hidden="true">
          {muted || micSuspended ? <MicIcon slashed /> : <WaveformIcon live={false} />}
        </span>
      </button>
      {open ? (
        <div id={panelId} ref={panel} className="handsfree-orb-controls" style={panelRect}>
          <VoiceControls />
        </div>
      ) : null}
    </div>
  );
}
