# Voice orb and mobile footer local tickets

Implementation contract: [specification](./voice-orb-and-mobile-footer-spec.md), [decisions](./autonomous-decisions/voice-orb-and-mobile-footer.md), and [glossary](../GLOSSARY.md). These are local work records associated with [issue #41](https://github.com/swairshah/bb-handsfree/issues/41), not published tracker issues. Independent challenge precedes implementation.

## Dependency graph and integration

`HF-1 → HF-2`

HF-1 delivers a complete mobile flow and persistent voice runtime. HF-2 adds the desktop flow on that runtime and completes documentation and integrated verification. There is no separate infrastructure or documentation-only ticket. Implement each on its own branch/worktree from the integration branch, review its acceptance evidence independently, then integrate in dependency order. Both target BB 0.46.1 / SDK 0.6.49; use npm commands in this standalone repository.

## HF-1 — Restore the normal list and provide persistent runtime/mobile footer controls

**Status:** integrated and independently reviewed (commits `154c11c`, `6b31933`). **Depends on:** none. **Unblocks:** HF-2.

**User outcome:** On mobile I can open Handsfree in the sidebar footer, start/control voice, close the controls, and keep the call and its tools working. The normal thread list remains usable. All clients gain route-independent bindings and realtime delivery, ready for the desktop orb.

**Scope and likely seams:** `app.tsx` registrations/runtime; extraction of a small shared voice runtime/control component if useful; `ui/sessions-panel.tsx` global subscription duplication; target SDK dependency/lockfile; focused registration/runtime/control tests. Preserve presenter and composer binding behavior. Use existing `voiceAgent.bindFallback`, surface methods, realtime validation, and lifecycle teardown; do not redesign agent/server internals.

**Acceptance:**

1. Remove `ThreadListWithVoiceBar`, its unused bar/type, and `experimental_threadList` registration. No `Original` use or user preference change remains. Verify the standard list with automatic selection or pinned `thread-list/thread-list`. An obsolete explicit `handsfree/voice-bar` pin needs the documented one-time user command `bb settings ui set sidebar.threadListProvider thread-list/thread-list`; do not claim automatic fallback or implement a migration/BB workaround. The current user has already pinned standard. Mobile list scrolling and selection are unaffected.
2. Register exactly one persistent app overlay on every client. It installs complete current-route fallback bindings and all six voice subscriptions listed in the spec, and synchronizes shortcuts without needing a composer. Initial presence query follows binding. Remove overlapping global session-control subscriptions and presence queries from both `AideVoiceButton` and `SessionsPanel`, keeping page-local `aide-log`. A desktop overlay may render nothing until HF-2.
3. Composer bindings still win over fallback sources, including selected New thread project and embedded composer scope. Removing an old source cannot clobber a newer one; removing the last composer leaves the current fallback. Absent/unrelated composers still reject draft tools honestly.
4. Register the actual SDK 0.6.49 experimental footer disclosure on mobile only. It shows state and applicable Start, Stop/Cancel, and Mute/Unmute actions. Existing desktop/mobile composer, Handsfree page, command palette, CLI/SDK, and mobile companion flow remain functional.
5. Disclosure is presentation only. Close/unmount it and navigate without a composer: a mocked call keeps its identity/binding, receives `voice-call`, `voice-mute`, presence/command/query, and thread notices, then renders the latest state when reopened. No repeated global handling from composer/page/disclosure duplicates.
6. Call cleanup remains attached to plugin-generation disposal and pagehide, not footer close, route changes, or composer cleanup. Remote stop/mute keeps the existing owner/mirror protocol; no server architecture change or paid call.
7. Confirm exact overlay/footer/hooks contract against installed 0.6.49; pin the SDK development dependency/lockfile to `0.6.49` and engines to `bb: ">=0.46.1"`, `bbPluginSdk: ">=0.6.49"`. Do not assume the older test package or a newer checkout proves compatibility.
8. Prove idle runtime mount and disclosure opening acquire no microphone and start no paid API request. Only explicit user start actions initiate voice.

**Demonstration and verification:** Actual-app registration assertions for desktop/mobile; runtime tests with fake RPC/realtime proving bind/query order, composer priority and closed-disclosure delivery; mobile disclosure keyboard/state/control test; mobile browser smoke with mocked voice, scrolling the native list and closing/reopening controls. Run `npm test`, `npm run typecheck`, and a local `bb plugin build`. Record target SDK/version evidence and output, avoiding production install/reload.

**Handoff:** Commit SHA, touched files, focused and full check results, mobile screenshot/evidence, and any limitations for the independent reviewer. Keep the desktop overlay component seam small enough for HF-2 to render the orb without creating another runtime.

## HF-2 — Add the draggable desktop orb and finish integration evidence

**Status:** implemented locally; browser verification and independent review pending. HF-1 integrated and reviewed. **Depends on:** HF-1.

**User outcome:** On desktop I see a static iridescent orb while voice is off, active iridescence while enabled, and accessible controls when I click it. I can drag it away from content; its position restores and stays reachable as the viewport changes.

**Scope and likely seams:** Desktop presentation in the persistent overlay; a compact orb/disclosure component; pure validated position/geometry helpers; plugin CSS using derived theme colors; focused pointer/keyboard/storage tests; README and relevant architecture/scenario documentation. Reuse HF-1's runtime and existing surface control methods. Do not add a second call owner or mobile floating controls.

**Acceptance:**

1. Render only for `!clientDescriptor.mobile`, including narrow desktop windows. Default to a 56 px orb bottom-right with 16 px preferred margin. Its click toggles controls and never toggles voice directly. The transparent overlay root passes clicks and scrolling to BB outside the orb/panel.
2. Idle is static; connecting is visibly pending with Cancel/Stop; live and muted have gentle iridescence, explicit distinct status and applicable Mute/Unmute/Stop controls. Owner mic suspension reads “Mic paused”; terminal failure follows existing feedback and idle state. Mirrors show known coarse state without inventing local speech or mic status.
3. Drag after movement greater than 6 px with pointer capture and initial offset preserved. Click below threshold opens controls; drag release cannot open them. Cancellation/lost capture restores the pre-gesture position without activation or persistence. Ignore unrelated pointers/non-primary buttons; clean up capture/listeners.
4. Restore only a valid versioned normalized position. Reject malformed/null/array/wrong-version/non-finite/non-numeric/out-of-range storage values. Storage read/write failures keep controls usable. Persist successful drag position locally without RPC/settings.
5. Clamp after restore, drag, and viewport resize; handle zero travel and tiny viewports. Keep orb and open controls reachable, placing/flipping/bounding the panel independently and scrolling oversized content internally.
6. Trigger and controls have labels, focus rings, sensible tab order, Enter/Space activation, expanded/control semantics, and Escape close/focus return. Mic-paused state is accessible; state is not color-only. Reduced motion disables new decorative animation; idle never animates. Keyboard repositioning is not required. No amplitude analysis, new audio path, hard-coded palette, scoped-CSS framework, or code comments.
7. Update README entry points and relevant `docs/handsfree-voice-architecture.md`, `docs/codebase-diagram.md`, and scenarios to distinguish surfaces sharing a module from separate realms. Explain mobile footer close versus call stop, desktop drag persistence, and unchanged composer/page controls. Keep documentation proportional and avoid a separate ticket.

**Demonstration and verification:** Tests for storage/geometry boundaries and actual click/drag/cancel/resize/remount behavior; local/mirrored state and action tests; keyboard and reduced-motion checks. Browser screenshots with mocked state on light/dark desktop, a narrow desktop viewport, and mobile with no orb. Demonstrate pointer pass-through and control bounds. Run final `npm test`, `npm run typecheck`, and `bb plugin build`; retain existing context/mobile-view/CLI regressions. Use a local harness or temporary output; no production install/reload or paid voice calls.

**Handoff and done:** Commit SHA, exact commands/results, screenshots or harness evidence, updated docs, and explicit verification limits. SDK/browser harness checks do not prove actual host footer placement or mobile OS backgrounding; state these gaps and distinguish host-source evidence from installed-host/real-device checks. Independent standards/spec review has no unresolved blocking findings; integrate into `feat/voice-orb-and-mobile-footer`. Local completion does not publish, install, or alter the diagnostic list preference.

## HF-1 acceptance evidence

- All 87 tests passed; typecheck and installed-BB plugin build passed with SDK 0.6.49 / BB 0.46.1 metadata.
- After reviewer fixes, all six registration/runtime tests and typecheck passed. Independent Standards and Spec reviewers accepted the revised change with no open findings.
- Isolated Chrome harness using actual app registrations, components, SDK context/realtime, and built CSS confirmed all-client overlay, mobile-only footer, no thread-list replacement, fallback-before-presence, and close/reopen with remote mute. Voice state was simulated; no microphone or paid API call.
- Exact target-host resolver was exercised: Automatic and pinned standard list select the bundled list. An obsolete explicit Handsfree pin needs the documented reset. Native footer placement/list scrolling, real audio, and mobile OS behavior remain unverified.

## HF-2 local acceptance evidence

- Local implementation base: `b234560da3158fa1252463ef6c6c2023fe0202dd`; desktop presentation reuses the persistent HF-1 overlay and shared controls/status. Runtime subscriptions, startup and server audio paths are unchanged.
- `node --import tsx --test tests/voice-orb*.test.*`: eight focused tests cover validated storage/geometry, disclosure actions and Escape focus, pointer threshold/offset/persistence/remount/resize, cancellation/lost capture/pointer filtering, blocked storage, and owner mic-paused/failed-start status through fake media.
- Red/green: original overlay lacked the desktop trigger; initial drag test failed without capture; geometry contracts failed before helpers existed. Removing cancellation rollback made its behavioral test fail (`188px` versus restored `728px`); restoring source returned it to green.
- Final `npm test`: **95/95 passed**. `npm run typecheck`, `bb plugin build .`, and `git diff --check` passed. Built metadata records SDK **0.6.49** and BB **0.46.1**.
- Browser screenshots, real Enter/Space activation, decorative motion/reduced motion, and click/scroll pass-through await the parent's isolated Chrome harness. JSDOM confirms synthetic events/state only. Native host footer placement/list scrolling, real audio, and mobile OS backgrounding remain outside this local evidence. No production install/reload, GitHub publication, preference mutation, or paid call occurred.

### HF-2 review fix: orb over the normal desktop sidebar

The initial candidate `8fe940354b89b11df6edf29f427d0eed4836754d` allowed the host
sidebar to cover the orb after dragging. Target `desktop-v0.46.1` source places
`apps/app/src/components/ui/sidebar.tsx` at `z-10`; `PluginAppOverlays.tsx` supplies
a `contents` wrapper without a layer. The shared UI dialog, dropdown-menu and
popover components use `z-50`. The plugin overlay root now uses layer 40, above
normal sidebar/content chrome and below host menus/dialogs. Its transparent area
retains `pointer-events: none`.

There is no permanent browser test runner in this npm repository. Retain this
behavioral regression at the actual browser seam when using the isolated harness:

1. Mount the actual app/SDK UI and built plugin CSS, with the sidebar fixture
   positioned at layer 10 to match the target host. Drag the orb over the sidebar.
2. At the orb center, require `document.elementFromPoint(...).closest(".handsfree-orb")`.
   Clicking there must open controls; hit testing inside the panel must reach
   its controls. This tests observable input delivery rather than a CSS value.
3. Hit testing in sidebar space outside orb/controls must still reach the sidebar.
   Place a temporary layer-50 fixture over the orb and require that fixture to
   receive the hit, preserving host menu/dialog precedence.

Red: `/tmp/handsfree-ui-check/browser run /tmp/handsfree-ui-check/accept-stacking.js`
returned `Example thread 1`, `orbReceivesClick: false`, and failed before repair.
After `bb plugin build .` and rebuilding the harness against `handsfree-hf2`, the
same command passed with `orbReceivesClick: true`.
`accept-stacking-boundaries.js` additionally passed control reachability,
sidebar pass-through and layer-50 precedence. The eight focused orb tests and
`git diff --check` also passed. These are Chrome fixture checks against actual
plugin UI/built CSS, supported by exact target-host source evidence; they do not
claim a production installation or native-host end-to-end verification.

## Final integration acceptance

The integration branch passes all 95 tests, typecheck and explicit BB 0.46.1 plugin build. Build metadata confirms SDK 0.6.49. The final actual-component Chrome rerun passes 52 component assertions and four stacking/hit-test assertions using the final built CSS. Standards, Spec and a fresh integration review have no unresolved findings. Screenshots show simulated voice state. See [verification evidence and limits](./voice-orb-and-mobile-footer-verification.md). Both tickets are complete locally; installation, publication and native/live-audio verification are outside this completed development run.
