# Accessibility TODO

This document tracks the work needed to achieve WCAG 2.2 A and AA conformance for the Chromium extension.

## Assessment summary

- WCAG 2.2 Level A: likely achievable after the keyboard, labeling, and interaction fixes below.
- WCAG 2.2 Level AA: achievable only if custom colors include contrast safeguards.
- The main blocker is that users can choose background, accent, and label colors that produce insufficient contrast.

## Level A blockers

- [ ] Add keyboard alternatives for drag-and-drop shortcut reordering.
- [ ] Add keyboard alternatives for adding shortcuts to empty grid cells.
- [ ] Ensure every image, icon, control, and interactive element has an accessible name.
- [ ] Make editing and deleting shortcuts fully usable with a keyboard.
- [ ] Ensure no essential drag-and-drop operation depends only on mouse interaction.
- [ ] Associate all form inputs with visible or accessible labels.
- [ ] Add accessible names and dialog relationships for modal dialogs.
- [ ] Ensure dialogs return keyboard focus to the control that opened them.
- [ ] Prevent keyboard focus from moving behind open modal dialogs.
- [ ] Verify that every action can be completed without hover or drag interaction.

## Level AA blockers

- [ ] Add automatic contrast validation for custom backgrounds and label colors.
- [ ] Reject unsafe custom color combinations or provide an automatic contrast-safe fallback.
- [ ] Add text-outline or shadow safeguards for labels while retaining the text-shadow option.
- [ ] Increase edit/delete controls to at least 24×24 CSS pixels.
- [ ] Provide at least 24×24 CSS pixels for tightly spaced interactive targets, or sufficient spacing around smaller targets.
- [ ] Ensure normal text has at least 4.5:1 contrast against its effective background.
- [ ] Ensure large text has at least 3:1 contrast against its effective background.
- [ ] Ensure UI component boundaries and focus indicators have at least 3:1 contrast.
- [ ] Add visible, high-contrast focus states for every interactive element.
- [ ] Check contrast in dark theme, light theme, and every custom accent/background combination.
- [ ] Avoid using color alone to communicate editing, selection, lock, or active states.

## Semantic and ARIA fixes

- [ ] Add `aria-labelledby` to `#dlg-item` and `#dlg-settings`.
- [ ] Give the shortcut grid an appropriate accessible structure or announcement.
- [ ] Preserve meaningful shortcut names when labels are hidden.
- [ ] Announce mode changes, successful imports/exports, and shortcut movement.
- [ ] Review `aria-pressed` states and synchronize them with visible UI state.
- [ ] Use localized accessible text consistently; avoid hard-coded Spanish text in JavaScript.
- [ ] Review dynamically generated edit/delete buttons for names and focus handling.

## Keyboard interaction

- [ ] Add arrow-key or Tab-based shortcut movement controls.
- [ ] Add keyboard shortcuts or buttons for moving a shortcut up, down, left, and right in edit mode.
- [ ] Ensure the settings dialog's controls follow a logical Tab order.
- [ ] Add a visible skip or focus path for the settings and item dialogs.
- [ ] Add Escape handling behavior for dialogs and verify focus restoration.
- [ ] Ensure file import/export controls are usable by keyboard and screen readers.

## Contrast implementation

- [ ] Implement a shared contrast calculation helper for foreground/background pairs.
- [ ] Expose an automatic label text contrast mode.
- [ ] Expose a warning when selected colors cannot meet 4.5:1.
- [ ] Preview color combinations and their resulting contrast ratios in settings.
- [ ] Define minimum contrast thresholds for search, dock, icon boxes, and modal controls.
- [ ] Test translucent accent colors against both bright and dark backgrounds.
- [ ] Prefer opaque text, borders, or outlines when translucent effects reduce readability.

## Testing checklist

- [ ] Run an automated accessibility scan on the new-tab page.
- [ ] Run an automated scan for both settings dialogs.
- [ ] Test with keyboard-only navigation.
- [ ] Test with browser zoom at 200% and 400%.
- [ ] Test at narrow viewport widths and maximum dialog height.
- [ ] Test in Chrome and Edge with forced colors or high contrast enabled.
- [ ] Test with screen reader announcement and browse modes.
- [ ] Test all locale files and dynamically localized accessible names.
- [ ] Test with labels hidden and visible.
- [ ] Test with light theme, dark theme, custom accent, custom background, and custom label colors.
- [ ] Test all backup import/export flows.
- [ ] Document pass/fail results for each WCAG criterion addressed.

## Definition of done

- [ ] No unresolved Level A or AA blocker remains.
- [ ] Automated and manual testing is documented.
- [ ] Keyboard-only users can add, edit, delete, move, import, and export shortcuts.
- [ ] Text and non-text UI components maintain the required contrast under default and user-selected configurations.
- [ ] Focus order and focus restoration are predictable.
- [ ] Dialogs and controls expose accurate accessible names and states.
