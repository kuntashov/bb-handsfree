import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { act, fireEvent, within, waitFor } from "@testing-library/react";
import { loadPluginApp, mountPluginContentScripts, renderSlot, type CapturedPluginApp, type RenderedSlot } from "@get-bb/plugin-sdk/testing/app";

import { installFakeVoiceMedia } from "./support/fake-voice-media.ts";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost", pretendToBeVisual: true });
const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, AbortController: dom.window.AbortController, IS_REACT_ACT_ENVIRONMENT: true };
const descriptors = Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
const directory = mkdtempSync(join(process.cwd(), ".handsfree-runtime-test-"));
let app: CapturedPluginApp;
let voiceAgent: typeof import("../voice/agent.ts").voiceAgent;
const rpc = {
  logEvent: () => ({ ok: true }),
  requestPresence: () => ({ ok: true }),
  getConfig: () => ({ shortcuts: { toggle: "Alt+V", mute: "Alt+M" } }),
  listSessions: () => ({ sessions: [], hasMore: false }),
  listPlugins: () => ({ plugins: [] }),
  sendVoiceCommand: () => ({ ok: true }),
  forceStop: () => ({ ok: true }),
  publishPresence: () => ({ ok: true }),
  createCall: () => ({ sdp: "simulated-answer", live: false }),
  runTool: (input: unknown) => ({ output: JSON.stringify(input), status: "success" }),
};

before(async () => {
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  Object.defineProperty(dom.window.navigator, "userAgent", { value: "Mozilla/5.0 (iPhone) Mobile Safari", configurable: true });
  const file = join(directory, "app.mjs");
  await build({ stdin: { contents: 'export { default } from "./app"; export { voiceAgent } from "./voice/agent";', resolveDir: process.cwd(), loader: "tsx" }, outfile: file, bundle: true, platform: "node", format: "esm", packages: "external", loader: { ".css": "empty" }, jsx: "automatic", logLevel: "silent" });
  const module = await import(pathToFileURL(file).href);
  voiceAgent = module.voiceAgent;
  app = await loadPluginApp(module);
});
after(() => {
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  dom.window.close();
  rmSync(directory, { recursive: true, force: true });
});

function mountOverlay(context: { threadId: string | null; projectId: string | null } = { threadId: null, projectId: null }) {
  return renderSlot(app.appOverlays[0], {}, { rpc, context });
}

function mountComposer() {
  const action = app.composerCustomizations[0].actions![0];
  return renderSlot(action, {}, { rpc, context: { threadId: "thread-a", projectId: "project-a" } });
}

test("cold routes install a usable binding before initial presence and synchronize shortcuts", async () => {
  const overlay = mountOverlay();
  try {
    assert.equal(overlay.inspection.rpcCalls.filter(call => call.method === "requestPresence").length, 1);
    assert.equal(overlay.inspection.rpcCalls.filter(call => call.method === "getConfig").length, 1);
    await overlay.behavior.emitRealtime("config-changed", {});
    assert.equal(overlay.inspection.rpcCalls.filter(call => call.method === "getConfig").length, 2);
    assert.equal(voiceAgent.getState(), "idle");
    assert.equal(within(overlay.container).queryByRole("button", { name: /Handsfree:/ }), null);
    assert.equal(overlay.inspection.rpcCalls.some(call => call.method === "createCall"), false);
  } finally { overlay.lifecycle.unmount(); }
});

test("one global subscription set handles CLI controls and notices even with composer and page mounted", async (t) => {
  const methods = ["onCallStarted", "setMuted", "ingestPresence", "applyVoiceCommand", "answerPresenceQuery", "enqueueThreadEvent"] as const;
  const spies = methods.map(method => t.mock.method(voiceAgent, method));
  const overlay = mountOverlay();
  const composer = mountComposer();
  const page = renderSlot(app.navPanels.find(panel => panel.id === "sessions")!, { subPath: "" }, { rpc });
  const surfaces = [overlay, composer, page];
  const emit = async (channel: string, payload: unknown) => {
    for (const surface of surfaces) await surface.behavior.emitRealtime(channel, payload);
  };
  try {
    await emit("voice-call", { nonce: 42 });
    await emit("voice-mute", { muted: "yes" });
    await emit("aide-thread-event", { kind: "idle" });
    assert.equal(spies[0].mock.callCount(), 0);
    assert.equal(spies[1].mock.callCount(), 0);
    assert.equal(spies[5].mock.callCount(), 0);
    await emit("voice-call", { nonce: "other-call" });
    await emit("voice-mute", { muted: true });
    await emit("voice-presence", { nonce: "remote-call", phase: "live", startedAt: 1000 });
    await emit("voice-command", { nonce: "remote-call", action: "mute" });
    await emit("voice-presence-query", {});
    await emit("aide-thread-event", { kind: "idle", threadId: "finished", title: "Finished work", detail: 42 });
    for (const spy of spies) assert.equal(spy.mock.callCount(), 1);
    assert.deepEqual(spies[5].mock.calls[0].arguments, [{ kind: "idle", threadId: "finished", title: "Finished work", detail: null }]);
    assert.equal(voiceAgent.getState(), "live");
    assert.equal(page.inspection.rpcCalls.some(call => call.method === "requestPresence"), false);
    assert.equal(composer.inspection.rpcCalls.some(call => call.method === "requestPresence"), false);
    const previous = page.inspection.rpcCalls.filter(call => call.method === "listSessions").length;
    await page.behavior.emitRealtime("aide-log", { sessionId: "remote-call" });
    assert.equal(page.inspection.rpcCalls.filter(call => call.method === "listSessions").length, previous + 1);
  } finally {
    for (const surface of surfaces.reverse()) surface.lifecycle.unmount();
    act(() => voiceAgent.ingestPresence({ nonce: "remote-call", phase: "idle" }));
  }
});

test("mobile disclosure reflects closed-call updates and relays explicit controls without owning runtime", async () => {
  const overlay = mountOverlay();
  const footer = app.experimentalSidebarFooterItems[0];
  assert.equal(footer.kind, "disclosure");
  if (footer.kind !== "disclosure") throw new Error("Expected disclosure");
  let controls: RenderedSlot | null = renderSlot(footer, { dismiss() {} }, { rpc });
  try {
    const ui = () => within(controls!.container);
    assert.ok(ui().getByText("Voice off"));
    assert.ok(ui().getByRole("button", { name: "Start Aide voice agent" }));
    assert.equal(ui().queryByRole("button", { name: "Mute Aide microphone" }), null);
    controls.lifecycle.unmount();
    controls = null;
    await overlay.behavior.emitRealtime("voice-presence", { nonce: "closed-call", phase: "connecting" });
    controls = renderSlot(footer, { dismiss() {} }, { rpc });
    assert.ok(ui().getByText("Connecting…"));
    assert.ok(ui().getByRole("button", { name: "Cancel Aide voice connection" }));
    assert.equal(ui().queryByRole("button", { name: "Start Aide voice agent" }), null);
    assert.equal(ui().queryByRole("button", { name: "Mute Aide microphone" }), null);
    controls.lifecycle.unmount();
    controls = null;
    await overlay.behavior.emitRealtime("voice-presence", { nonce: "closed-call", phase: "muted", startedAt: 1000 });
    controls = renderSlot(footer, { dismiss() {} }, { rpc });
    assert.ok(ui().getByText("Muted"));
    const unmute = ui().getByRole("button", { name: "Unmute Aide microphone" });
    unmute.focus();
    assert.equal(document.activeElement, unmute);
    fireEvent.click(unmute);
    assert.equal(overlay.inspection.rpcCalls.filter(call => call.method === "sendVoiceCommand").length, 1);
    assert.equal(controls.inspection.rpcCalls.length, 0);
    fireEvent.click(ui().getByRole("button", { name: "Stop Aide voice session" }));
    assert.equal(voiceAgent.getState(), "idle");
    assert.equal(overlay.inspection.rpcCalls.filter(call => call.method === "forceStop").length, 1);
    assert.ok(ui().getByRole("button", { name: "Start Aide voice agent" }));
    assert.equal(overlay.inspection.rpcCalls.some(call => call.method === "createCall"), false);
  } finally {
    controls?.lifecycle.unmount();
    overlay.lifecycle.unmount();
    act(() => voiceAgent.ingestPresence({ nonce: "closed-call", phase: "idle" }));
  }
});

test("a simulated call survives closed controls and route/composer changes with correct tool context", async () => {
  const media = installFakeVoiceMedia(navigator);
  let overlay = mountOverlay({ threadId: "route-a", projectId: "project-a" });
  const footer = app.experimentalSidebarFooterItems[0];
  if (footer.kind !== "disclosure") throw new Error("Expected disclosure");
  let controls: RenderedSlot | null = renderSlot(footer, { dismiss() {} }, { rpc });
  const composer = mountComposer();
  let newComposer: RenderedSlot | null = null;
  let toolId = 0;
  const tool = async (name: string, args = {}) => {
    const callId = `tool-${++toolId}`;
    act(() => media.event({ type: "response.function_call_arguments.done", name, call_id: callId, arguments: JSON.stringify(args) }));
    await waitFor(() => assert.ok(media.sent.some(event => event.item?.call_id === callId)));
    return media.sent.find(event => event.item?.call_id === callId)!.item!.output!;
  };
  try {
    assert.equal(media.acquisitions, 0);
    fireEvent.click(within(controls.container).getByRole("button", { name: "Start Aide voice agent" }));
    assert.equal(voiceAgent.getState(), "connecting");
    await waitFor(() => assert.ok(media.peer?.localDescription));
    act(() => media.channel.onopen?.());
    const nonce = voiceAgent.getSessionId();
    assert.ok(nonce);
    assert.equal(media.acquisitions, 1);
    controls.lifecycle.unmount(); controls = null;
    assert.equal(voiceAgent.getSessionId(), nonce);
    assert.equal(JSON.parse(await tool("get_context")).threadId, "thread-a");
    const oldOverlay = overlay;
    overlay = mountOverlay({ threadId: "route-b", projectId: "project-b" });
    oldOverlay.lifecycle.unmount();
    newComposer = renderSlot(app.composerCustomizations[0].actions![0], {}, { rpc, composer: { scope: { kind: "new-thread", projectId: "selected-project" } } });
    composer.lifecycle.unmount();
    assert.deepEqual(JSON.parse(await tool("get_context")), { name: "get_context", args: {}, threadId: null, projectId: "selected-project", onNewThreadScreen: true });
    await newComposer.behavior.setComposerScope({ kind: "new-thread", projectId: "changed-project" });
    assert.equal(JSON.parse(await tool("get_context")).projectId, "changed-project");
    await tool("set_composer_text", { text: "First line" });
    await tool("append_composer_text", { text: "Second line" });
    assert.equal(newComposer.inspection.composer.text, "First line\nSecond line");
    newComposer.lifecycle.unmount(); newComposer = null;
    assert.deepEqual(JSON.parse(await tool("get_context")), { name: "get_context", args: {}, threadId: "route-b", projectId: "project-b", onNewThreadScreen: false });
    assert.match(await tool("set_composer_text", { text: "No draft" }), /No matching composer/);
    await tool("start_thread");
    assert.deepEqual(overlay.inspection.navigateCalls.at(-1), { method: "toCompose", options: { projectId: "project-b", focusPrompt: true } });
    await overlay.behavior.emitRealtime("voice-presence-query", {});
    const presenceInput = overlay.inspection.rpcCalls.filter(call => call.method === "publishPresence").at(-1)?.input;
    assert.ok(presenceInput !== null && typeof presenceInput === "object" && "nonce" in presenceInput);
    assert.equal(presenceInput.nonce, nonce);
    await overlay.behavior.emitRealtime("voice-mute", { muted: true });
    assert.equal(voiceAgent.getState(), "muted");
    assert.equal(media.track.enabled, false);
    controls = renderSlot(footer, { dismiss() {} }, { rpc });
    assert.ok(within(controls.container).getByText("Muted"));
    assert.equal(voiceAgent.getSessionId(), nonce);
    controls.lifecycle.unmount(); controls = null;
    await overlay.behavior.emitRealtime("voice-command", { nonce, action: "unmute" });
    assert.equal(voiceAgent.getState(), "live");
    await overlay.behavior.emitRealtime("voice-command", { nonce, action: "stop" });
    assert.equal(voiceAgent.getState(), "idle");
    assert.equal(media.peer?.closed, true);
    assert.equal(media.track.readyState, "ended");
  } finally {
    act(() => voiceAgent.stop()); controls?.lifecycle.unmount(); composer.lifecycle.unmount(); newComposer?.lifecycle.unmount(); overlay.lifecycle.unmount(); media.restore();
  }
});

test("generation disposal and pagehide retain teardown ownership", async () => {
  for (const teardown of ["pagehide", "generation"] as const) {
    const media = installFakeVoiceMedia(navigator);
    const overlay = mountOverlay();
    const scripts = await mountPluginContentScripts(app, { pluginId: "handsfree", generation: 1 });
    try {
      act(() => voiceAgent.toggleFromSurface());
      await waitFor(() => assert.ok(media.peer?.localDescription));
      act(() => media.channel.onopen?.());
      assert.equal(voiceAgent.getState(), "live");
      if (teardown === "pagehide") act(() => window.dispatchEvent(new dom.window.Event("pagehide")));
      else await act(() => scripts.lifecycle.dispose());
      assert.equal(voiceAgent.getState(), "idle");
      assert.equal(media.peer?.closed, true);
      assert.equal(media.track.readyState, "ended");
    } finally { await scripts.lifecycle.dispose(); overlay.lifecycle.unmount(); act(() => voiceAgent.stop()); media.restore(); }
  }
});
