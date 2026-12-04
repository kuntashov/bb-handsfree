import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { loadPluginApp } from "@get-bb/plugin-sdk/testing/app";

test("the actual app preserves standard threads and registers persistent runtime with mobile-only footer controls", async () => {
  // Bundle source only to handle CSS/TSX, retaining the real SDK registration
  // harness and all actual app registration code. No microphone is started.
  const directory = mkdtempSync(join(process.cwd(), ".handsfree-registration-test-"));
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
  const descriptors = ["window", "document", "navigator"].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  try {
    for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator })) {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    }
    const file = join(directory, "app.mjs");
    await build({ entryPoints: ["app.tsx"], outfile: file, bundle: true, platform: "node", format: "esm", packages: "external", loader: { ".css": "empty" }, jsx: "automatic", logLevel: "silent" });
    for (const mobile of [false, true]) {
      Object.defineProperty(dom.window.navigator, "userAgent", { value: mobile ? "Mozilla/5.0 (iPhone) Mobile Safari" : "Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome", configurable: true });
      const app = await loadPluginApp(() => import(`${pathToFileURL(file).href}?mobile=${mobile}`));
      const page = app.navPanels.find(panel => panel.id === "sessions");
      assert.ok(page);
      assert.equal(app.appOverlays.length, 1);
      assert.equal(app.threadLists.length, 0);
      assert.equal(app.experimentalSidebarFooterItems.length, mobile ? 1 : 0);
      if (mobile) {
        const footer = app.experimentalSidebarFooterItems[0];
        assert.equal(footer.kind, "disclosure");
        assert.equal(footer.label, "Handsfree");
        assert.equal(footer.icon, "AudioLines");
      }
      assert.equal(app.composerCustomizations[0]?.actions?.[0]?.id, "voice-agent");
      assert.equal(app.contentScripts[0]?.id, "aide-voice-lifecycle");
      assert.equal(app.tabs.filter(tab => tab.id === "companion" && tab.context.kind === "nav-panel").length, mobile ? 1 : 0);
      assert.equal(app.tabs.some(tab => tab.id === "thread-workspace" && tab.context.kind === "thread"), mobile);
    }
  } finally {
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
    dom.window.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
