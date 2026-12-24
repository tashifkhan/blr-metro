# Changelog

All notable changes to **Namma Metro** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.0] - 2026-12-26

- The Android download is about a quarter of its old size.
- Trips you've planned open offline. Until now a saved plan was never read back.
- Fares and notices that couldn't be refreshed are marked as saved copies, with the time they were saved.
- Reversing a trip or changing a station no longer shows the old trip's fare while the new one loads.
- BTM Layout, SG Palya and NS Palya-JP Nagar keep their capital letters.
- The station picker opens faster, and the app redraws less as you use it.
- The website opens faster. On a slow phone, Plan shows in about 2 seconds instead of 4, and station and line pages show their text before the app has loaded.
- Losing signal while the website is open shows your saved data instead of loading forever.
- Every station and line has its own web page and title, and search engines can find them. Broken links say so.
- The API runs in Mumbai and answers repeat requests from a cache, and a slow BMRCL site no longer slows every request. Its overview page lists every endpoint with a button to try it.

## [1.2.2] - 2026-12-18

- On Android 14 and later, swipe back from Appearance to preview Settings behind it. Drag back to the edge to cancel, or release to return to Settings.

## [1.2.1] - 2026-12-01

- On Android, swipe back from the app's main screen to preview the home screen before you leave.

## [1.2.0] — 2026-11-28

- Directions to a station open the right place. BMRCL's feed has a slipped zero in 30 station coordinates, so Seetharam Palya's directions led to a field near Mandya, 154 km away. The API now repairs those, checks each one against its neighbours on the line, and takes OpenStreetMap's position for the few it can't repair.
- Every station on the network map sits where it really is. 35 of them used to be guessed along a straight line and marked approximate.
- The near-me button on the map finds your closest station in the Android and iOS apps too. It used to only recentre the map there. The app asks for location while it's open, never in the background.
- blr-metro.tashif.codes/api has an overview page that links the web app, the Android app and the docs. Swagger UI is also at /api/docs.
- blr-metro.vercel.app now redirects to blr-metro.tashif.codes.

## [1.1.2] — 2026-11-27

- Panning and pinching the map stays smooth on 120 Hz phones. Station names used to make every redraw copy a screen-sized image once per name; now the phone's graphics chip draws the map and nothing redraws while your finger is down.
- A quick swipe keeps the map gliding and slowing down. Touch it to stop.
- Dragging or pinching past the edge of the detailed map shows the whole network's lines, lakes and stations instead of blank space. The detail fills in when the map stops.
- Pinching to zoom keeps the spot between your fingers in place. Lifting one finger before the other used to shift the map, often upwards.

## [1.1.1] — 2026-11-27

- Panning and pinching the network map no longer lags. The map handles touch on the UI thread and skips drawing anything off screen.
- The official schematic and the Phase map zoom a smaller preview, so pinching stays smooth. Saving a map still saves the full-size file.
- On the website, pinching or Ctrl+scrolling over a map zooms the map, not the page. Scrolling past a station's map moves the page as before.
- About shows the API address, blr-metro.tashif.codes/docs, and tapping it opens the docs.

## [1.1.0] — 2026-11-26

- Plan, Map, Network, Saved and Alerts replace the old Search and Lines tabs. Network lists every line, and typing in its field switches to station matches. Old search and line links still open.
- Save a place or a trip and start it again from Plan. Saved holds the full list.
- Settings is its own page, with Appearance and About behind it. Appearance adds Studio and Plain beside Material, and each style keeps its own corners.
- The network map draws terrain and water, with more detail as you zoom in.
- The app rotates with the device. Portrait is no longer locked.

## [1.0.0] — 2026-11-20

The first Android release. The same app has run at [blr-metro.tashif.codes](https://blr-metro.tashif.codes) since November. This version ships it as a signed APK on GitHub Releases and in the F-Droid repo at `tashif.codes/fdroid/repo`.

### Added

- Journey planning between any two Namma Metro stations, with least distance and minimum interchange routes. When the two routes differ, swipe sideways on the results to switch between them.
- Fares from BMRCL for each trip: token, smart card at peak and off-peak, and group ticket.
- Station search with Kannada names, a line list with each line's stations in order, and station pages.
- A network map you can pan and pinch, with station names beside the track, a sheet for the selected station, and Near me. Near me only picks a station when your position is precise to within 1 km.
- BMRCL notices. Tapping one opens its PDF.
- Saved station lists and journeys for offline use. Answers served from the cache say so on screen.
- Light, dark and Material You themes, a setting to turn off page animations, and quiet haptics that stay off routine taps.
- Shared journey links. On Android and iOS they point at `blr-metro.tashif.codes`, so someone without the app can open them in a browser.
- Download for Android buttons on the website's sidebar and in its Get the app panel, both pointing at `tashif.codes/download/blr-metro`.

### Fixed

- The website asked for Roboto Flex without loading it, so text fell back to the system font. It now loads from Google Fonts like the Delhi app.

### Known gaps

- BMRCL publishes no travel times, first or last trains, gates or platforms, so the app leaves those out rather than guess.

[Unreleased]: https://github.com/tashifkhan/blr-metro/compare/v1.2.2...HEAD
[1.2.2]: https://github.com/tashifkhan/blr-metro/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/tashifkhan/blr-metro/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/tashifkhan/blr-metro/compare/v1.1.2...v1.2.0
[1.1.2]: https://github.com/tashifkhan/blr-metro/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/tashifkhan/blr-metro/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/tashifkhan/blr-metro/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/tashifkhan/blr-metro/releases/tag/v1.0.0
