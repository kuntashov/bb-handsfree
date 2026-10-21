import test, { after } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { installFakeVoiceMedia } from "./support/fake-voice-media.ts";
import { installTestPluginRuntime, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { act, fireEvent, within, waitFor } from "@testing-library/react";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost", pretendToBeVisual: true });
const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true };
const descriptors = Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
installTestPluginRuntime();
const { VoiceAppOverlay } = await import("../ui/voice-app-overlay.tsx");
const { voiceAgent } = await import("../voice/agent.ts");
after(() => {
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  dom.window.close();
});
const rpc = { createCall: () => ({ sdp: "simulated-answer", live: false }), logEvent: () => ({ ok: true }), requestPresence: () => ({ ok: true }), getConfig: () => ({ shortcuts: {} }), publishPresence: () => ({ ok: true }), sendVoiceCommand: () => ({ ok: true }), forceStop: () => ({ ok: true }) };
const mount = () => renderSlot({ component: VoiceAppOverlay }, {}, { rpc });

test("desktop disclosure opens without a call, exposes mirrored state and closes with Escape focus return", async () => {
  const slot = mount();
  const ui = within(slot.container);
  try {
    const trigger = ui.getByRole("button", { name: /Handsfree: Voice off/ });
    trigger.focus();
    fireEvent.click(trigger, { detail: 0 });
    assert.equal(trigger.getAttribute("aria-expanded"), "true");
    assert.equal(trigger.getAttribute("aria-controls"), ui.getByRole("group", { name: "Handsfree voice controls" }).parentElement?.id);
    assert.ok(ui.getByRole("button", { name: "Start Aide voice agent" }));
    assert.equal(slot.inspection.rpcCalls.some(call => call.method === "createCall"), false);
    await slot.behavior.emitRealtime("voice-presence", { nonce: "orb-mirror", phase: "connecting" });
    assert.ok(ui.getByRole("button", { name: "Cancel Aide voice connection" }));
    assert.equal(ui.queryByRole("button", { name: "Mute Aide microphone" }), null);
    await slot.behavior.emitRealtime("voice-presence", { nonce: "orb-mirror", phase: "muted", startedAt: 1000 });
    const unmute = ui.getByRole("button", { name: "Unmute Aide microphone" });
    unmute.focus();
    fireEvent.keyDown(unmute, { key: "Escape" });
    assert.equal(trigger.getAttribute("aria-expanded"), "false");
    assert.equal(document.activeElement, trigger);
    assert.equal(voiceAgent.getState(), "muted");
    fireEvent.click(trigger);
    fireEvent.click(ui.getByRole("button", { name: "Unmute Aide microphone" }));
    assert.equal(slot.inspection.rpcCalls.filter(call => call.method === "sendVoiceCommand").length, 1);
    fireEvent.click(ui.getByRole("button", { name: "Stop Aide voice session" }));
    assert.equal(voiceAgent.getState(), "idle");
    assert.equal(slot.inspection.rpcCalls.filter(call => call.method === "forceStop").length, 1);
    fireEvent.pointerDown(document.body);
    assert.equal(trigger.getAttribute("aria-expanded"), "false");
  } finally {
    act(() => voiceAgent.ingestPresence({ nonce: "orb-mirror", phase: "idle" }));
    slot.lifecycle.unmount();
  }
});

function pointer(element: Element, type: string, x: number, y: number, pointerId = 1, button = 0, isPrimary = true) {
  const event = new dom.window.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button });
  Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: isPrimary } });
  fireEvent(element, event);
}

function capture(button: HTMLButtonElement) {
  let held: number | null = null;
  button.setPointerCapture = id => { held = id; };
  button.hasPointerCapture = id => held === id;
  button.releasePointerCapture = id => { if (held === id) held = null; };
  return () => held;
}

function resize(width: number, height: number) {
  Object.defineProperties(window, { innerWidth: { value: width, configurable: true }, innerHeight: { value: height, configurable: true } });
  fireEvent(window, new dom.window.Event("resize"));
}

test("drag preserves pointer offset, suppresses activation, persists only completed moves, and rescales on remount", () => {
  window.localStorage.clear();
  resize(800, 600);
  let slot = mount();
  try {
    let trigger = within(slot.container).getByRole("button", { name: /Handsfree:/ }) as HTMLButtonElement;
    const held = capture(trigger);
    pointer(trigger, "pointerdown", 748, 548);
    assert.equal(held(), 1);
    pointer(trigger, "pointermove", 754, 548);
    assert.equal(trigger.style.left, "728px");
    pointer(trigger, "pointermove", 220, 120);
    assert.ok(Math.abs(parseFloat(trigger.style.left) - 200) < 0.01);
    assert.equal(trigger.style.top, "100px");
    assert.equal(window.localStorage.getItem("bb-handsfree:orb-position"), null);
    pointer(trigger, "pointerup", 220, 120);
    fireEvent.click(trigger, { detail: 1 });
    assert.equal(trigger.getAttribute("aria-expanded"), "false");
    assert.equal(held(), null);
    assert.ok(window.localStorage.getItem("bb-handsfree:orb-position"));
    slot.lifecycle.unmount();
    slot = mount();
    trigger = within(slot.container).getByRole("button", { name: /Handsfree:/ }) as HTMLButtonElement;
    assert.ok(Math.abs(parseFloat(trigger.style.left) - 200) < 0.01);
    assert.equal(trigger.style.top, "100px");
    resize(444, 344);
    assert.ok(Math.abs(parseFloat(trigger.style.left) - 108) < 0.01);
    assert.ok(Math.abs(parseFloat(trigger.style.top) - 58) < 0.01);
    resize(40, 40);
    assert.equal(trigger.style.left, "0px");
    assert.equal(trigger.style.top, "0px");
    assert.equal(trigger.style.width, "40px");
  } finally { slot.lifecycle.unmount(); resize(1024, 768); window.localStorage.clear(); }
});

test("cancelled and lost-capture drags roll back without writes; other pointers cannot hijack the gesture", (t) => {
  window.localStorage.clear();
  resize(800, 600);
  const writes = t.mock.method(dom.window.Storage.prototype, "setItem");
  const slot = mount();
  const trigger = within(slot.container).getByRole("button", { name: /Handsfree:/ }) as HTMLButtonElement;
  const held = capture(trigger);
  try {
    for (const end of ["pointercancel", "lostpointercapture"]) {
      pointer(trigger, "pointerdown", 740, 540, 9, 2);
      pointer(trigger, "pointerdown", 740, 540, 9, 0, false);
      assert.equal(held(), null);
      pointer(trigger, "pointerdown", 740, 540);
      pointer(trigger, "pointermove", 200, 200, 2);
      assert.equal(trigger.style.left, "728px");
      pointer(trigger, "pointermove", 200, 200);
      assert.equal(trigger.style.left, "188px");
      pointer(trigger, "pointerup", 200, 200, 2);
      assert.equal(held(), 1);
      pointer(trigger, end, 200, 200);
      assert.equal(trigger.style.left, "728px");
      assert.equal(trigger.style.top, "528px");
      assert.equal(held(), null);
      fireEvent.click(trigger, { detail: 1 });
      assert.equal(trigger.getAttribute("aria-expanded"), "false");
      assert.equal(writes.mock.callCount(), 0);
    }
    pointer(trigger, "pointerdown", 740, 540);
    pointer(trigger, "pointermove", 734, 540);
    pointer(trigger, "pointerup", 734, 540);
    fireEvent.click(trigger, { detail: 1 });
    assert.equal(trigger.getAttribute("aria-expanded"), "true");
    assert.equal(writes.mock.callCount(), 0);
    pointer(trigger, "pointerdown", 740, 540);
    slot.lifecycle.unmount();
    assert.equal(held(), null);
  } finally { slot.lifecycle.unmount(); writes.mock.restore(); resize(1024, 768); }
});

test("blocked storage leaves dragging and disclosure usable in memory", (t) => {
  resize(800, 600);
  const reads = t.mock.method(dom.window.Storage.prototype, "getItem", () => { throw new Error("blocked"); });
  const writes = t.mock.method(dom.window.Storage.prototype, "setItem", () => { throw new Error("quota"); });
  const slot = mount();
  try {
    const trigger = within(slot.container).getByRole("button", { name: /Handsfree:/ }) as HTMLButtonElement;
    capture(trigger);
    assert.equal(trigger.style.left, "728px");
    pointer(trigger, "pointerdown", 740, 540);
    pointer(trigger, "pointermove", 200, 200);
    pointer(trigger, "pointerup", 200, 200);
    fireEvent.click(trigger, { detail: 1 });
    assert.equal(trigger.style.left, "188px");
    assert.equal(trigger.getAttribute("aria-expanded"), "false");
    fireEvent.click(trigger, { detail: 0 });
    assert.ok(within(slot.container).getByRole("button", { name: "Start Aide voice agent" }));
  } finally { slot.lifecycle.unmount(); reads.mock.restore(); writes.mock.restore(); resize(1024, 768); }
});

test("owner mic suspension has explicit accessible status and failed startup returns the orb to voice off", async (t) => {
  const media = installFakeVoiceMedia(navigator);
  const slot = mount();
  const ui = within(slot.container);
  try {
    const trigger = ui.getByRole("button", { name: /Handsfree: Voice off/ });
    fireEvent.click(trigger);
    assert.equal(media.acquisitions, 0);
    fireEvent.click(ui.getByRole("button", { name: "Start Aide voice agent" }));
    await waitFor(() => assert.ok(media.peer?.localDescription));
    act(() => media.channel.onopen?.());
    assert.ok(ui.getByRole("button", { name: /Handsfree: Connected/ }));
    const deny = t.mock.method(navigator.mediaDevices, "getUserMedia", async () => { throw new dom.window.DOMException("denied", "NotAllowedError"); });
    act(() => { media.track.muted = true; media.track.onmute?.(); });
    await waitFor(() => assert.ok(ui.getByText("Mic paused")));
    assert.ok(ui.getByRole("button", { name: /Handsfree: Mic paused/ }));
    assert.equal(trigger.getAttribute("data-active"), "true");
    fireEvent.click(ui.getByRole("button", { name: "Stop Aide voice session" }));
    const calls = slot.inspection.rpcCalls.filter(call => call.method === "createCall").length;
    fireEvent.click(ui.getByRole("button", { name: "Start Aide voice agent" }));
    await waitFor(() => assert.ok(ui.getByRole("button", { name: /Handsfree: Voice off/ })));
    assert.ok(ui.getByRole("button", { name: "Start Aide voice agent" }));
    assert.equal(slot.inspection.rpcCalls.filter(call => call.method === "createCall").length, calls);
    assert.equal(trigger.getAttribute("data-active"), "false");
    deny.mock.restore();
  } finally { act(() => voiceAgent.stop()); slot.lifecycle.unmount(); media.restore(); }
});
