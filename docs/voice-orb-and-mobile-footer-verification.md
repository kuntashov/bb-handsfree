# Voice orb and mobile footer verification

Local development is complete on `feat/voice-orb-and-mobile-footer`. Implementation commits: `154c11c`, `6b31933`, `8fe9403`, `78f8431`; upstream base: `478ec216a500384b96ddf4df49fc8cf2dec23aa5`. Governing [specification](./voice-orb-and-mobile-footer-spec.md) and [tickets](./voice-orb-and-mobile-footer-tickets.md).

## Final integrated checks

- `npm test`: **95 passed, zero failed or skipped**.
- `npm run typecheck`: passed.
- `"$BB_CLI" --version`: **0.46.1**; `"$BB_CLI" plugin build .`: passed. Both generated app and server metadata identify SDK **0.6.49**, built with BB **0.46.1**.
- Independent Standards and Spec review accepted each slice and the subsequent fixes. A fresh integration reviewer found no blockers.
- BB core and the installed plugin cache were not edited. No production install/reload, remote publication, microphone acquisition or paid voice call was performed.

Use the exact current CLI when reproducing: the explicit-workdir shell on the development host also has an older `bb` 0.44.0 launcher on PATH. Final browser checks used the artifacts rebuilt with the current CLI.

## Browser acceptance

The isolated Chrome harness bundles the actual plugin, SDK 0.6.49 testing adapter and final generated plugin CSS. It uses host-equivalent `data-bb-plugin-root`/`data-bb-plugin="handsfree"` wrappers and installed host theme CSS. Voice states and call-control actions are deterministic; fallback bindings, realtime callbacks and SDK context are real adapter paths. External fetch, microphone and peer-connection attempts are blocked; no such attempts occurred.

Final rerun: **22 desktop + 23 adversarial + 7 mobile = 52 passing component assertions**, plus **four passing layer/hit-test assertions**.

Covered behaviors:

- All-client persistent overlay, mobile-only footer and no thread-list replacement.
- Fallback binding before presence; composer priority; runtime and tools survive presentation close/unmount.
- Static idle; connecting, live, muted and mic-paused labels; active iridescence; reduced motion.
- Enter/Space, Tab and Escape/focus return, including keyboard activation after drag or cancellation.
- Click versus drag, pointer capture, pointercancel/lost-capture rollback, persistence and reload.
- Invalid/blocked storage, normalized restoration, resize, narrow desktop and a 180×100 bounded internally scrolling disclosure.
- Start, Cancel, Mute, Unmute and Stop dispatch existing methods; no call starts when controls merely open.
- Outside click/scroll pass-through; closed mobile footer receives realtime mute and notices and reopens with current state.
- Light/dark theme screenshots with actual scoped CSS.

The additional stacking regression failed before repair: a target-equivalent layer-10 sidebar received the hit instead of the dragged orb. Layer 40 repaired the same actual-CSS hit test. Further checks confirmed reachable controls, empty-area pass-through and host layer-50 precedence. Native source evidence and scenario are recorded in [HF-2](./voice-orb-and-mobile-footer-tickets.md).

The preserved thread artifacts are under `handsfree-verification` beside the development checkout: screenshots, acceptance scripts, harness source, final logs, build metadata and hashes. The disposable harness was served at `http://127.0.0.1:19342` with a separate Chrome profile/debug endpoint. Every browser script sets its own viewport.

## Practical limits

This is local component/runtime verification, not installation into the running BB app. The host sidebar/footer shell is simulated: screenshots do not prove native footer placement or native list scrolling. iOS Safari, Android WebView, OS suspension, real audio permissions and a live call were not exercised. Existing voice-agent/media tests use browser fakes and the server tests retain real SQLite through the SDK harness.

Exact target-host resolver code was exercised separately: Automatic and a pinned `thread-list/thread-list` select the bundled list. BB 0.46.1 does not recover an explicitly pinned removed `handsfree/voice-bar`; use the documented one-time command:

```sh
bb settings ui set sidebar.threadListProvider thread-list/thread-list
```

The implementation does not change this preference. CI was not run remotely because no branch was published.
