# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-12-07

### Added

- Added English, Spanish, and Catalan interface translations.
- Added localized extension name and description metadata for browser extension stores.
- Added a language selector and support for browser-selected locales.
- Added IndexedDB storage for uploaded background images and shortcut icons.
- Added color or image backgrounds with adjustable overlays and local image support.
- Added installation documentation in English and Spanish.
- Added extension-store icons and screenshots.

### Changed

- Improved the settings and options layout for localized content.
- Updated example configurations and documentation.
- Reduced extension storage permissions by moving uploaded assets to IndexedDB.

### Fixed

- Fixed the locale structure for Edge Store publishing.

## [1.1.0] - 2026-12-04

### Added

- Added the option to open shortcut links in a new tab or the current tab.
- Added text shadows for shortcut labels.
- Added an accent-color option for interface elements.
- Added a dedicated configuration file for settings and bookmarks.
- Added lock or block mode to hide editing controls and prevent shortcut movement.
- Added improved options controls and presentation.
- Added accessibility work to prepare for WCAG A and AA levels.

### Changed

- Improved CSS presentation and the block-mode experience.
- Improved the README preview and examples.

### Fixed

- Fixed the start-page initialization issue.
- Fixed opening links in a new tab.

## [1.0.0] - 2026-12-02

### Added

- Added the initial customizable new-tab page for Chromium-based browsers.
- Added search using the browser's default search engine.
- Added sortable shortcuts in a configurable grid.
- Added access and editing modes.
- Added light and dark themes.
- Added solid-color backgrounds with a configurable color overlay.
- Added configuration and bookmark JSON backup export and import.
- Added options to open installed web apps in app windows or new tabs.
