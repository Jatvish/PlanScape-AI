# Accessible controls and responsive workspaces

Implemented 10 October 2026 as a focused production-readiness UI phase. No reconstruction, normalized schema, geometry/physics, furniture assets or backend changes.

## Behaviour

- Viewer heading and Show/Hide controls stay visible. Starts at 900 px or narrower default to collapsed controls; the current session retains the user's choice. The scrolling controls body preserves draft values and all existing actions. Project file picking uses the visible Open saved project button; its native input is hidden and excluded from Tab order.
- Pale-green keyboard outlines and clearer normal-control borders apply to viewer, studio and plan-editor controls. Narrow controls have 44 px minimum height. Help/source copy is brighter. Native button/checkbox/select semantics and pressed states remain.
- Left/Right and Home/End move focus within local plan/mode/category/furniture-group buttons, skipping disabled/hidden buttons. Enter/Space activate normally; moving focus does not select or start a walk. Modifiers, composition and typing retain native behaviour. No global arrow-key listener was introduced.
- Non-modal studio and plan editor receive focus when opened. Loading notices also expose a reachable return action. Close returns focus to the visible opening control; entering an editing subview repairs focus when its originating button is removed. No Tab trap: the scene and other uncovered controls remain usable. Escape closes a studio from its non-input controls; typing/selects, active gestures and pending placement retain their existing behaviour.
- Enter submits person height; range errors are linked through aria-describedby/aria-invalid, with the existing alert. Enter also applies the wall/ceiling display height. Physical validation/ranges and canonical plan dimensions are unchanged.
- Seven studio categories wrap without clipped labels. Catalogue/header are separate, groups wrap, and narrow editing panels occupy at most 55dvh with a sticky Close header. Whole-view clipping stops keyboard/browser focus scrolling the entire 3D page; inner workspaces remain scrollable. Covered HUD controls are excluded from keyboard navigation through visibility, including full-width flooring. Scene statistics/coordinate overlays cannot cover the relevant studio UI.

## Files changed

- `apps/web/src/app/App.tsx`: compact controls, local choice navigation, project-input visibility, workspace return focus and display-height validation.
- `apps/web/src/app/LazyFeature.tsx`, `EvidenceWorkspace.tsx`: loading/editor entry focus.
- `apps/web/src/interiors/InteriorsPanel.tsx`: panel entry/return, keyboard Escape, local category/family focus movement and navigation order.
- `apps/web/src/controls/WalkthroughControls.tsx`: native Enter submission and associated errors/help.
- `apps/web/src/ui/usePanelFocus.ts`, `choiceNavigation.ts`: small shared UI helpers; no new dependencies.
- `apps/web/src/styles.css`: focus/contrast, compact HUD, category wrapping, responsive panel limits and contained scrolling.
- `docs/MANUAL_CHECKS.md`, `NEXT_TASKS.md`, `NEW_CHAT_HANDOFF.md`, this note; `artifacts/ui-accessibility/` evidence.

## Verification

- `npm test`: 1,208 tests / 94 files pass. Existing geometry/schema/shortcuts/save tests retained.
- `npm run lint`, `npm run build` (includes type checking): pass.
- `python -m pytest`: 417 pass; `ruff check .` and `mypy app tests`: pass (56 source files).
- `node --test scripts/build-load-report.test.mjs`: six pass; production startup audit stays within the existing budget, retaining deferred studio/evidence/physics/avatar features.
- Actual Codex-browser checks used the existing synthetic ten-item room save through Open saved project, rather than injected application state. The file-picker button still works. Tested 320×568, 390×844, 844×390, 1024×768 and 1366×768: no whole-page horizontal overflow/scroll shift; category labels fit and the catalogue remains scrollable.
- Checked all seven studio categories, category/family arrows and Home/End without premature activation, keyboard model inspection, Back to editing focus, Close/Escape focus restoration, Escape safety in a select, invalid/valid Enter height and retained ten furniture items. Plan-editor entry/return and loading focus were checked; extraction/API requests were not exercised in this UI-only preview.
- Measured new normal button border/background contrast 5.28:1 and focus ring/background contrast 12.90:1 for the inspected studio control. These measurements do not constitute a complete accessibility certification.

## Acceptance and remaining work

MC-126–130 remain pending until the user explicitly confirms them. Full normal-browser walking, preferred browser/zoom, screen-reader and intended-device acceptance remain human checks. Direct 3D placement/dragging still uses a pointer; existing measurement fields remain available for precise edits. This phase does not complete security/deployment/backups or centralised production error reporting. The next recommended phase is useful production error reporting and recoverable request failures, preserving current project and optional-chunk recovery. The three user-declined development phases remain removed, and Multi-storey Beta stays separate.
