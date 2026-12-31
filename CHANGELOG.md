# yv

## 0.8.0

### Minor Changes

- [#70](https://github.com/lakshmaji/yv/pull/70) [`2b06823`](https://github.com/lakshmaji/yv/commit/2b0682311f9585750c21e5fe0c38559b1debffd8) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Boards: in icon style "Use fill colour" is now on by default and fills each icon with its component's colour. Untick it to leave icons plain.

- [#63](https://github.com/lakshmaji/yv/pull/63) [`5bc5e3d`](https://github.com/lakshmaji/yv/commit/5bc5e3de770e84a43b62a2b7fa4a270a56ae65b6) Thanks [@lakshmaji](https://github.com/lakshmaji)! - On Linux the system title bar and menu bar are replaced by buttons in the app's own top edge: settings, help, minimize, maximize and close. This gives the space back to the app.

- [#68](https://github.com/lakshmaji/yv/pull/68) [`01f4b07`](https://github.com/lakshmaji/yv/commit/01f4b07487cf9887deff55085ef3308e084113fb) Thanks [@lakshmaji](https://github.com/lakshmaji)! - A new setting hides the memory and CPU bar along the bottom. While it is hidden yv stops measuring, unless usage metrics are on.

- [#67](https://github.com/lakshmaji/yv/pull/67) [`a0178d7`](https://github.com/lakshmaji/yv/commit/a0178d7cef9ebb04816bb3e6fbd24c4750be477a) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Boards: any box, containers included, can have a background in icon style too (it colours the icon itself), a transparent background, and round or sharp corners.

- [#68](https://github.com/lakshmaji/yv/pull/68) [`01f4b07`](https://github.com/lakshmaji/yv/commit/01f4b07487cf9887deff55085ef3308e084113fb) Thanks [@lakshmaji](https://github.com/lakshmaji)! - The board can also be built as a web page (`make web`) and served from any static host. Boards are saved in the browser and export to the same files the app imports.

### Patch Changes

- [#63](https://github.com/lakshmaji/yv/pull/63) [`5bc5e3d`](https://github.com/lakshmaji/yv/commit/5bc5e3de770e84a43b62a2b7fa4a270a56ae65b6) Thanks [@lakshmaji](https://github.com/lakshmaji)! - The Commands and Board switch moved to the top-left, with the board's breadcrumbs beside it.

- [#64](https://github.com/lakshmaji/yv/pull/64) [`5b43667`](https://github.com/lakshmaji/yv/commit/5b436676fddad723f3347526774dbcc60a09528d) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Dropdowns look and behave the same on macOS, Linux and Windows.

- [#60](https://github.com/lakshmaji/yv/pull/60) [`0597797`](https://github.com/lakshmaji/yv/commit/0597797a59bf17e1314f13a75e47421efd2019a9) Thanks [@lakshmaji](https://github.com/lakshmaji)! - With a diagram open the left panel holds only the components; the project list stays on the screens before it.

- [#65](https://github.com/lakshmaji/yv/pull/65) [`37d0769`](https://github.com/lakshmaji/yv/commit/37d0769a991e3f7d986c87e0e0c575c52a54282f) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Checkboxes look the same on macOS, Linux and Windows.

- [#68](https://github.com/lakshmaji/yv/pull/68) [`01f4b07`](https://github.com/lakshmaji/yv/commit/01f4b07487cf9887deff55085ef3308e084113fb) Thanks [@lakshmaji](https://github.com/lakshmaji)! - The launch screen closes by itself after a minute. A click still closes it at once, and replaying it starts the minute again.

- [#67](https://github.com/lakshmaji/yv/pull/67) [`a0178d7`](https://github.com/lakshmaji/yv/commit/a0178d7cef9ebb04816bb3e6fbd24c4750be477a) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Board: names and technologies in icon style no longer lose their descenders.

## 0.7.0

### Minor Changes

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: component versions. Every component starts as "version 1". **New version** (in the inspector, or right-click a box) copies the one shown — its details, what is inside it, the connections it makes and the workflows that start inside — so you can revise it, name it and switch between them, and replays re-run against the version picked. Versions are saved in the board file, which an older yv refuses rather than dropping them.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Find a component on the board with ⌘F, whatever level it is on, and go to it.

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: projects and folders. With no board open the tab is a grid of your projects, and of the folders and boards inside one, each with a picture of its top level; the left panel and breadcrumbs follow the same tree. Rename, duplicate, move and delete from the cards — duplicating a project or folder copies everything in it. Boards you already had move into a project called "My boards".

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: drag the inner edge of the side panels or the replay log to resize them, and double-click it to go back. The side panels start a little narrower, giving the canvas more room.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Past board runs say which versions of their components they went through.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Duplicate a box on the board, with everything inside it and the connections among them, from the inspector or its right-click menu.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Duplicate a command from its editor: what the form shows is added as a new command after the original, ready to be renamed.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - ⌘↵ and ⌘S (Ctrl on Windows and Linux) save the open editor: a command, a shortcut, project or app settings, environments, a board component or a design.

### Patch Changes

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Escape in the Add Group form closes only the form.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Pasting a script of several lines into the Add Command box keeps its lines instead of joining them with spaces. Enter still adds the command; Shift+Enter starts a new line.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - On the board, a Delete waiting to be confirmed no longer carries over to the next thing you select, where "Yes, delete" removed that one instead.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Selecting text in a dialog and releasing outside it no longer closes the dialog and throws away what you typed.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Command output that overstrikes with backspaces, such as `man`'s bold text or a spinner, shows the final text instead of the raw characters.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A `yv.yaml`, export or shared project with a Unicode direction override in a command or folder is refused: it would be shown in a different order from the one it runs in, so what you reviewed would not be what ran.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: in a small window the breadcrumb no longer cuts every name short in the bird's-eye view.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A connection's transforms no longer offer route, fan out, enqueue and respond, which only a box can do: added to a connection they did nothing.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Components added by click leave room for an arrow between them.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Clicking a component in the palette adds it to a clear spot in view instead of on top of the last one.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - ⌘B on the Board now folds its boards and components panel. It used to fold the hidden Commands sidebar instead, as did ⌘B typed over a dialog.

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: the replay panel is a single row until there is a run to replay, leaving its space to the canvas, and on a narrow window its controls wrap instead of squeezing the scrubber away.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A board's description can be emptied. It kept the last thing typed, which came back the next time you looked at the board.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Double-clicking a box on the board opens it once, without also selecting or opening something inside.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Duplicating a project, folder or board asks what to call the copy.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board no longer takes text it cannot export. A protocol typed as "HTTP/2" is kept as "http2", and the other fields stop at the length a board file holds.

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: the inspector's header stays put while its fields scroll, descriptions show a third line, and JSON boxes grow to fit what is in them.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board list and project cards show a board's current number of elements.

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: a long list of boards scrolls within the top third of the left panel instead of pushing the components off screen, and the Designs heading lines up with the others.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Projects and folders can be moved, with everything in them.

- [#53](https://github.com/lakshmaji/yv/pull/53) [`b4a03bf`](https://github.com/lakshmaji/yv/commit/b4a03bf1c7e5c679e334989468d77a51bd11796f) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board has one header across the whole window: the breadcrumb sits beside the Commands | Board tabs and cuts long names short, the toolbar has a row of its own that no longer wraps down to the smallest window, and the side panels line up with the canvas.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Importing a board file with many mistakes no longer fills the board with them; the list scrolls.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board no longer freezes for a quarter of a second after each change while it saves itself.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board's saved file no longer keeps growing as you edit, and new boards start smaller.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board text in accented or non-Latin scripts is limited by characters rather than bytes, so whatever a field accepts can also be exported.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board no longer lets you add more than 32 transforms in one place or 32 ops in one transform: one more and the whole board could not be exported.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Deleting a board from the Board tab's side panel asks first, and the row buttons show on hover.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A broken `yv.yaml` now says what is wrong: the line of a syntax error, the key with the wrong kind of value, or the missing `id`. It said only "no project found in file".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The activity calendar no longer prints two month names on top of each other when its first week spans a new month.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - In a narrow window the activity calendar now opens on today, not on the oldest months, and keeps the weekday names in view as it scrolls.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Cancelling the folder picker no longer marks the command as failed: nothing ran.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Clicking the board now leaves whatever text field you were typing in, so Delete and the other board keys act on what you clicked instead of editing the field.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - ⌘K, ⌘F and ⌘B, and Ctrl+C and Ctrl+D in an interactive command's input box, now work with Caps Lock on.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The dashboard's daily and weekly charts now group by your local day. Before, they were cut at midnight UTC, so runs could show under the wrong date.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Importing a project from a file or a nearby device now refuses one with two commands sharing an id, which mixed up their output, and a sidebar colour that is not `#rgb` or `#rrggbb` is refused everywhere (it could make the app load a remote image).

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Clearing the output of a running command no longer hides it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The Projects and Groups columns stop widening at 420px, so a column can no longer be dragged past the window edge where it cannot be dragged back.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command whose edit fails to save is now left as it was, with the editor keeping what you typed.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Deleting a shortcut now asks first, as does deleting a group that has commands or a folder of its own. One press of ✕ used to throw them away.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Escape or a click outside no longer throws away unsaved edits in the command, shortcut, environment and board component editors: they ask first.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Cancelling a connection request now closes the prompt on the other device. It stayed for up to two minutes, and typing the code there still let in a device whose user had given up.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A second device asking to connect now waits until the first request is answered. It took the first one's place while its code was being typed, and the first could no longer be answered.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command's output has a Copy button beside Clear, which stays on the right whether or not there is an exit status beside it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - ⌘D no longer switches to the Dashboard while a dialog is open, which closed a half-filled share and lost the files picked for it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - With less than a year of history kept, the dashboard's activity figures now say how many days they cover instead of "last 365 days".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - On Windows and Linux the Dashboard shortcut is now Ctrl+Shift+D, so Ctrl+D reaches an interactive command as end of input.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The dashboard says "1 run" and "1 active day", not "1 runs" and "1 active days".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Show the dashboard range you picked last. A slower query for a longer range
  could arrive after it and fill the charts with the wrong period.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The dashboard no longer scrolls its charts behind the Commands and Board tabs.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command description can no longer borrow the app's own styles with `class` or
  `id`. A description in a `yv.yaml` could use them to draw a dialog of its own
  over the whole window.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A link in a command description now opens in your browser. Following it used to replace the app with that page, with no way back.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - ⌘B and ⌘I make a command description's selection bold or italic, and take it off again.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A link written as SVG or MathML in a command description no longer replaces the app with that web page when clicked. Descriptions now show HTML and markdown only.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Undo works again after using a formatting button in a command description.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Escape closes the question before deleting a design.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - In the drawing editor, dragging the text size slider or the colour picker is one
  undo step, not one for every value it passed through.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: in a small window the design editor fits its drawing canvas, so Save stays in view.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - In the drawing editor, a change that changes nothing is no longer an undo step.
  Undoing the selected shape and then pressing Delete, or picking a colour, used
  to throw away the redo.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: typing text into a design works. The press that opened the text box also closed it, so nothing could be typed; drawing also tinted the whole canvas on macOS and Linux.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The shortcut and project settings dialogs keep what you typed when a save fails or an import reloads the projects while they are open.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The description, project settings and environments dialogs now take the keyboard when they open, so typing no longer goes into a field behind them (a running command's input, say).

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A dialog button that cannot be pressed yet, such as Send with nothing chosen, now looks it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - If Discovery could not start, opening it again now tries again and says so if it still cannot. It used to look as though it was searching, with nothing running.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Rescanning for devices can no longer crash the app in the rare case where a nearby device is announced at the same moment.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Pressing Enter or Save twice in quick succession no longer adds a command or a
  shortcut twice.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Double-clicking Run no longer stops the command it just started, and double-clicking Stop no longer starts it again.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The drawing editor now redoes with Ctrl+Y, as the board does.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Editing a command now starts in its Label field, and closing the editor puts the focus back where it was.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - An emoji in a name no longer turns into "�" in the two-letter project and group
  avatars, or in the badge of one of your own board components.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Clearing a box, workflow or board name to type a new one no longer raises "needs a name", a notice that stayed up after the rename. A field left empty shows the name it still has.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A project or group with no commands says so, and where to add one, instead of showing a blank panel.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Project settings says a name is needed instead of ignoring Save when it is empty.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A shortcut whose commands have all been deleted says it has none, and its Run is faded out instead of turning the card green for running nothing.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Line environment names up beside their colour in the Environments dialog; an
  environment that was not active had its name pushed to the right.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Switching projects quickly can no longer show one project's environments under another, where saving them would have overwritten its secrets.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Escape closes the environment menu.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A value of several lines pasted into an environment variable, such as a private key, keeps its line breaks instead of being joined into one line.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A new environment gets a name no other one has, so adding one after deleting another no longer fails to save.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Keep secrets masked in the Environments dialog: removing a revealed variable
  unmasked the secret that moved into its place.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - An environment switch that fails to save now shows the environment your commands will still run with.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A post-command now stops at its first failing step. Before, `cd somewhere; do-something` carried on when the `cd` failed, and the post-command was reported as a success.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command with post-commands now stops at its first failing line, as commands without them already did. Before, the lines after a failure still ran and the run was reported as a success.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Closing the command editor or Project Settings with Escape while it asked about a delete no longer leaves the question waiting on the next command or project you open, where "Yes, delete" removed that one instead.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board's warning before exporting your own components now takes the keyboard, so typing no longer goes into the field behind it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - With fish as your shell, commands no longer start with a "set: --erase: option requires an argument" error in their output.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Adding a group, variable, environment or hook puts the cursor in it, ready to type.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: the floating style panel for boxes and arrows can be folded away with **Style ▾** when it covers the diagram, and stays folded until you open it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A group called "All" no longer appears as a second, undeletable "All" entry.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Moving the last command out of a group no longer leaves that group selected: the list shows All again, where before it sat empty with no group highlighted.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - After a crash mid-write, the next dashboard run or import-history entry is no
  longer lost together with the half-written one.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The activity heatmap's oldest day now counts every run of that day, not only those after the current time of day.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - **Recent imports** keeps showing the newest ones however long the log grows. After 5,000 imports it stopped at the 5,000th.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Importing a `yv.yaml` by hand for a project you already have now says to use
  **Scan folder** to update it. The documentation said it replaced the project;
  only the scan's review does.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Escape on About, Keyboard Shortcuts or the update dialog closes just that one. It
  used to close the editor open under it as well.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - About, Keyboard Shortcuts and the update dialog take the keys while they are
  open. Typing used to go on into the form hidden under them.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Typing with an input method (Japanese, Chinese, Korean and others) no longer submits early: the Enter or Escape that accepts or drops a word stays with the input method, instead of renaming, sending, closing a dialog or running a search result.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Italic on part of a word in a command description now shows as italic, not as underscores or asterisks.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Text typed into a JSON box on the board (properties, request packet, transform arguments) is no longer lost when you click the canvas to leave it, or written into the next arrow you click.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A settings, projects or environments file that is a symlink (kept in a dotfiles folder, say) stays one. Saving used to replace the link with a copy, so the linked file stopped changing.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A simulation that finishes after you have moved to another board or workflow is no longer replayed there, and "Running…" shows only on the board it runs for.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - On Linux, CPU figures now show what each command is using now. Before, they averaged its whole life, so a server idle after a heavy start looked busy and a runaway one looked idle; with BusyBox there were no figures at all.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Commands get the right PATH when your shell prints something as it starts, or when it is fish, and a startup file that hangs or leaves a process running no longer stalls every run.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A `yv.yaml` label of up to 200 characters is accepted in any script. Labels were counted in bytes, so a 70-character Japanese label was refused as "longer than 200 characters".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Output lines longer than 64 KB are now broken between characters, so a non-ASCII character at the break no longer shows as `�`.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Receiving a file with a long name in a non-Latin script, or with many emoji, now works. The name was cut in the middle of a character, which macOS refuses, so the whole transfer failed.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A transfer that takes longer than 15 minutes no longer leaves the two devices
  disconnected. The connection now lasts while the transfer runs, and for 15
  minutes after it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Memory and CPU for a running command now include its child processes. A command that only starts the real work (npm, Gradle, `cd web && …`) showed a few megabytes however much it used.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The dashboard's memory chart is now titled "Memory profile": it plots typical against peak memory, not memory over time as it said.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Settings and Scan for yv.yaml, picked from the menu, no longer open over another
  dialog, where closing them meant dealing with the one underneath first.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Messages such as "Save failed", "Import failed" or "Imported 3 projects" now appear on macOS, where they were silently dropped.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command sampled just as it was starting no longer shows up in the dashboard a
  second time, under an internal name and with no project or group.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Saving settings no longer throws away the minute of CPU and memory samples being
  collected.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The dashboard's Command view no longer merges commands that share a name across projects: each gets its own series, labelled with its project when names collide.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Grouped by project or group, and in "Other", the dashboard no longer shows a
  peak below the memory or CPU those commands typically held together.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Editing a command of several lines no longer runs the lines together: the command and its hooks are edited in boxes that keep every line.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Keep command names and buttons on screen in a narrow window. At the minimum
  window width, names were hidden entirely, a running command's Stop button was
  cut off, and a long shortcut name pushed its Run button out of view.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The New Project form starts in its name field, creates on Enter and closes on Escape, and no longer makes two projects when Create is pressed twice.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A new install starts with no projects, and says how to add one, instead of a sample project holding one developer's own folders and commands.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Typing a fraction into a component's latency no longer turns "0.5" into 50 on macOS and Linux, and a workflow seed that is not a whole number is refused instead of stopping the board from being saved.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A share offer from a nearby device can't be accepted by accident. Its Accept
  button waits half a second after the prompt appears, and the second click of a
  double-click is ignored, so clicking Done on one transfer no longer risks
  accepting the next.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - An offer from another device that expired or failed no longer leaves the prompt stuck on "Receiving…", and a transfer too large for the disk is now reported.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A second offer from a nearby device now waits for the first to be answered instead of replacing it on screen.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The scan review says "1 command", not "1 commands".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A chatty command no longer slows the app down: its output is added a few times a second instead of line by line.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Scrolling up in a command's output now stays where you left it instead of jumping back to the end on every new line.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Arrow keys in the command search keep their place when the mouse is resting on the list.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Commands that page their output, such as `git log`, no longer hang at "Press RETURN to continue" in the packaged app. Commands now see `TERM=dumb`, `PAGER=cat` and `GIT_PAGER=cat`; variables in the active environment still override them.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - After a live re-run, the Past runs list no longer names the run you had opened, so you can pick it again to see it as it ran.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - What a nearby device calls itself, its project and its files is cleaned before yv shows it: a right-to-left override could make `report…fdp.exe` read as a PDF, and line breaks could pass for part of the prompt. Received files lose such characters too.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - On Windows and Linux, keyboard shortcuts are labelled with Ctrl instead of ⌘, and the shortcuts dialog shows a PC keyboard with Windows' own keys for Settings (Ctrl+Shift+S) and the shortcuts list (F1).

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Relative paths in a `yv.yaml` now work: `workingDir`, `groupPaths` and command folders are taken from the folder holding the file, and `~` is your home folder. Exporting into the project's folder writes relative paths, so the file can be committed as it is, and the export dialog now opens there.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A post-command stopped at its timeout now says so in the output.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Wait for post-commands. When the command itself exited first, their output was
  dropped and a failing post-command still showed success; Stop could not stop
  them, and running the command again left the old ones going.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command whose id ends in `:post` (such as `new:post`) now counts as running:
  quitting and updating ask about it, and its CPU and memory are shown. Input
  typed into it can no longer go to another command's post-command.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A pre-command such as `a && b` whose first half fails now stops the run, as the docs say a failed pre-command does. A step that may be skipped is written `if a; then b; fi`.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A pre-command with a backslash in it, such as `printf 'a\nb'`, is now announced in the output exactly as written.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A sound being previewed in Settings stops when the dialog is closed with Escape.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Progress bars that rewrite their line by moving the cursor, as many Node tools do, now show one line per step instead of running together. Terminal control codes that showed up as stray characters are removed too.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Choosing a folder for a new project fills in its name when the name is empty.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Project Settings asks before Escape or a click outside drops unsaved changes.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Pressing Escape on a prompt from another device no longer also closes the form underneath it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A share offer or connect request that arrives while you are typing in the ⌘K search no longer takes the keys from it, where Return could decline it unseen. Closing one puts you back where you were.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Running a command that is still running (from a shortcut or ⌘K) now waits for the old run to exit before starting the new one, so a server can take its port back. A command or post-command that ignores SIGTERM is killed after three seconds, whether it was stopped, replaced or timed out, and quitting no longer waits the full three seconds when everything exits at once.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - On Windows and Linux, answering Yes now quits (or restarts to update) while commands are running; the app could not be quit that way before. Enter now means No there.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - When the board refuses a C4 level, such as a component for a box that holds containers, the list now stays on the level the box has. It went on showing the refused one.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command's working folder typed as a relative path, such as `web`, now means a folder inside the project's, as it does in a `yv.yaml`. It was looked for wherever yv itself had been started from.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Groups can be renamed: double-click one, or press ✎.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Choosing a folder in place of a missing project folder fixes it for the whole project, not one group.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board no longer keeps redrawing after a replay. Every beat of a replay started another drawing loop, and these carried on after pausing, when the replay ended and on other tabs, using CPU until you quit.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A playing or looping replay now holds its place while you are on the Commands tab, instead of going on drawing where nobody can see it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The scan review now shows where each command runs when that isn't the config's own folder, and highlights folders outside it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A finished command shows how long it ran.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Two projects whose commands share an id, such as two repos that both declare `up`, no longer stop each other's runs or show each other's output.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Running a command in a project that has no folder now asks you to pick one, as
  it does for a folder that has gone missing. It used to run wherever yv itself
  had been started from.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Running a command near the bottom of the list now scrolls its output into view, and in a small window the output box is short enough to fit the list with its Stop button.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Two nearby devices with the same name can now both be shared with. Clicking either dinosaur used to open a share with the same one of them.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Two devices sending you a file with the same name at the same time no longer corrupt it: the second is saved as "name (2)".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Quitting right after an edit on the Board tab no longer loses it: yv saves the board before it closes.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command that cannot start, say because its folder is missing, now says why in its output instead of just turning red.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - When a file ticked in the scan review can't be imported after all (it changed or broke while the dialog was open), a message now says which and why. The dialog closed without a word.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The scan review's Import button waits half a second after the dialog appears,
  so a click already on its way when a background scan opens it can't import.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A scan interval edited into `settings.json` outside 15 minutes to a week is now brought into that range. A very short one rescanned the folder over and over, and a very large one could make yv scan without pausing.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The Scan dialog shows the folder you picked last: a slower scan started earlier, or from a dialog you closed, no longer replaces its results.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A `yv.yaml` that is a link is now held to the 1 MB limit, and one linked to a device such as `/dev/zero` is refused. A scan could read it until the app ran out of memory.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Scanning now works when the scan folder is itself a link, such as `~/code` pointing to another disk. It found nothing and gave no reason.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A scan that finds two files for the same project, as in two clones or worktrees
  of a repo, now ticks only one of them and says why. Importing both kept
  whichever came last, without saying so.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Saving the settings no longer pushes the next background scan back, unless the scan folder or its interval changed.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A background scan no longer opens its import dialog over a share's connect code, a dialog on the board or the ⌘K search; the Scan folder button shows the count instead.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The search now says when it lists only the first 50 matches ("50 of 120"), rather than showing 50 as the count.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A click inside the ⌘K search keeps the typing in it, so ↑ ↓ and ↵ go on working.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Picking a search result from the dashboard, the discovery map or the board now shows the command. Search no longer opens over a dialog, and Escape in the search closes only the search.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Importing into an empty project list, by file, scan or share, now selects a project instead of leaving the screen empty.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Settings: the Browse and Choose clip buttons match the rest of the app. They were drawn as white system buttons.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Settings: Escape or a click outside now asks before dropping changes you have not saved.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Opening Settings, or a background scan opening its import dialog, takes the keyboard from the field you were typing in, so Enter no longer adds a command or sends input behind the dialog. Closing puts you back.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Escape no longer closes the share dialog while something is being sent.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Sending a file that is too big, a folder or unreadable now says so, even when
  its name contains "connect", "reset" or "timeout".

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Another device on the network can no longer make yv use unbounded memory with an oversized share offer.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A device receiving files now saves only the files it was shown, under those names, in that order: a sender can no longer deliver different or extra files after you accept.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The share dialog no longer switches to showing another project when something arrives from another device while it is open. It showed the first project while Send still sent the one you had chosen.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Sharing files again after a failed send now waits for the other device before showing progress, instead of showing how far the failed attempt got.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The sharing dialogs and "No devices nearby" now take the keyboard when they open, and give it back when they close, like the other dialogs.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Fix the Edit Command dialog at short window heights: the description box was
  drawn over the Interactive checkbox and the pre-hook fields. The dialog now
  scrolls instead.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: in a short window the replay log starts smaller, so the diagram it replays on keeps more room. Dragging it works as before.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Fix creating, editing and deleting shortcuts, and "Change Path" for a group:
  since the move to SolidJS none of them did anything, and creating the first
  shortcut of a project raised an error. Deleting a group now also forgets the
  folder it ran in.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Dragging a shortcut's steps into order now works: the list showed one order, saved another, and matched neither what was dragged.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A `yv.yaml` or imported project with two shortcuts of one id, or a shortcut with none, is now refused with the reason: such shortcuts ran, showed and deleted as one. A scanned `yv.yaml` also needs a name on every shortcut, as its specification says, and holds at most 100.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Long command names no longer make the shortcut editor's list scroll sideways.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The shortcut dialog opens with the cursor in the name, ready to type.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A shortcut no longer stays running for good when one of its commands is run again while the shortcut waits on it; that step counts as stopped.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Run every shortcut step in its own group's folder and its own project. A
  shortcut started from a group tab ran all its steps in that group's folder,
  and selecting another project while it ran sent the remaining steps into that
  project's folder with its environment variables. A command with its own
  working folder is no longer asked to pick the project folder first.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Many shortcuts no longer push the command list and the Add Command form out of the window: the shortcuts scroll within their own part of the panel.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Commands run in a 100-column terminal instead of one of size zero, so tools that lay out to the terminal's width format their output properly.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - An update download whose connection goes quiet now fails after a minute instead of hanging until yv is restarted.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A running shortcut now has a Stop button on its card, which stops the step it is on and goes no further. Before, its Run button was only greyed out, and the running step could be hidden in another group.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Stop commands that are removed while running: deleting a running command or
  its project, or importing a config without it, left it running with no way to
  stop it short of quitting. A project whose delete fails to save keeps its
  environments, and deleting another project no longer switches the view.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command you stop now says "stopped" above its output. It used to say "exited -1" (or 143) in red, as though it had failed.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Stopping a step of a shortcut, or Stop All, now ends the shortcut. A process that exits cleanly when stopped no longer lets the next step start.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Tab now stays inside the open dialog. It used to move into the page hidden
  behind it, where typing changed a form you could not see.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A folder typed as `~/…` in project or command settings now works: commands run there instead of failing or asking for a folder.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - On the board, clicking a style or colour that is already chosen is no longer an
  undo step. ⌘Z used to appear to do nothing afterwards, and anything you had
  undone could not be redone.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A command from a `yv.yaml` without a label now goes by its id, and can be edited and saved without one. The command editor says what is missing instead of ignoring Save.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - An environments file that cannot be read is no longer overwritten by the next save, which lost every project's secrets, and saving it can no longer leave it half-written.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A projects file that cannot be read (after a hand edit, say) is no longer replaced by the sample project: the app says what is wrong with it and writes nothing over it.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A settings.json that cannot be read, say after a typo from a hand edit, is no longer overwritten with defaults by saving settings or picking a drone. The error names the file to fix.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - After **Later** on a downloaded update, **Check for Updates** now brings back **Restart now**, instead of offering to download it again (and losing it if you were offline).

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Restarting to install an update now actually restarts: the app no longer refuses to quit afterwards and leaves the relaunch waiting. The button shows that it is installing and cannot be pressed twice.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The dashboard's usage chart now shows the hours, days and weeks in which nothing ran as zero, instead of leaving them out and drawing runs far apart side by side.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Show command output as whole lines. A large output was cut wherever the
  terminal happened to split it, so about one line in twenty appeared as two,
  sometimes with stray blank lines. Window-title sequences no longer show up as
  text.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - The board's workflow list no longer goes blank when you rename the workflow it shows, and "Enters at" no longer names a different box after an undo or an arrange.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A date written in a `yv.yaml` or board file, such as a label of `2024-01-01`, is read as written instead of as `2024-01-01T00:00:00Z`.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Exporting a command, hook or description whose first line is blank or indented no longer writes a `yv.yaml` that cannot be read back.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - A `yv.yaml` or board file with a value of the wrong kind now says which key and what it takes, such as `id must be text: put it in quotes`, instead of a message about Go types.

- [#54](https://github.com/lakshmaji/yv/pull/54) [`6742080`](https://github.com/lakshmaji/yv/commit/674208080b9a9c0e31e2bfd66275322bbc161f89) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Output lines that count no failures, such as cargo's "0 failed" after a clean test run, are no longer coloured as errors.

## 0.6.0

### Minor Changes

- [#41](https://github.com/lakshmaji/yv/pull/41) [`4a9d135`](https://github.com/lakshmaji/yv/commit/4a9d135ca90d86a53d33195c3bfa58d96090e662) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: arrange and readability. Pick a layout for the bird's-eye view (grid, or layered left-to-right / top-to-bottom) and drag boxes there in Edit mode, saved with the board; draw arrows straight, bent round boxes or curved; colour them by protocol with a key, or give any connection its own colour; draw any arrow by hand in Edit mode, draw.io style — drag its line, its runs or corners, add and remove corners, and drag either end round its box; and click an arrow or a box to highlight it and what it connects. Board files gain `layout`, `edgeStyle`, `edgeColors`, an element's `birdsEye` and a relation's `color` and `route`.

- [#46](https://github.com/lakshmaji/yv/pull/46) [`2d70db7`](https://github.com/lakshmaji/yv/commit/2d70db756d066096710bb69e8191c3f694482085) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: style each arrow, Excalidraw style. Selecting an arrow opens a floating panel with its colour, stroke width (thin, bold, extra bold), stroke style (solid, dashed, dotted), its own shape (straight, curved or elbow, overriding the board's) and the head at each end (none, arrow, triangle, dot or bar). Board files gain a relation's `strokeWidth`, `strokeStyle`, `edgeStyle`, `startHead` and `endHead`.

  Fixed in the macOS and Linux app: dragging a box no longer selects its text instead of moving it, and dragging a component from the palette onto the canvas adds it where it is dropped (it did nothing there before). Components can now also be dragged from the palette into the bird's-eye view: onto a frame to go inside it, or onto the board for the top level. In Edit mode a tool strip on the canvas adds a Line tool (`L`): press on a box and drag to another to connect them, in the level view or bird's-eye.

- [#50](https://github.com/lakshmaji/yv/pull/50) [`5b7d1d3`](https://github.com/lakshmaji/yv/commit/5b7d1d31db09a588d6380b54d2e20f42ca327e32) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Auto arrange a board with ELK, and draw arrows as buses. **Arrange → Auto arrange** lays out what's on screen in one undoable step, so arrows run one way with few crossings: the open level, plus the inside of every box you've expanded, or, in bird's-eye, every level at once with frames around their contents. The new **Bus** arrow style bends arrows at right angles and bundles them: every arrow going into a box from the same side runs along one shared trunk, then fans out to its own spot on that box, so a busy service reads as one tidy bundle. Pick it for the whole board in Arrange or for a single arrow in its style panel. Dragging part of a bus arrow lets you reshape that one by hand.

- [#38](https://github.com/lakshmaji/yv/pull/38) [`0343501`](https://github.com/lakshmaji/yv/commit/0343501b82a2ea45cc80028f769728fe43c68ee0) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Add a bird's-eye view to the Board tab. **⊞ Bird's-eye** in the toolbar shows every level of a board at once: each group is drawn as a frame around what's inside it, all the way down to the leaves, and each depth has its own dashed or dotted border so you can see which frame a box belongs to. Click a box to select it; double-click to open that spot in the level view, or press `Esc` to go back. Replays play in it too.

- [#40](https://github.com/lakshmaji/yv/pull/40) [`174cbba`](https://github.com/lakshmaji/yv/commit/174cbba08a52e1547de1d40ec1f4b34dfcad6c4a) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: fold away the left (boards and components), right (inspector) and bottom (replay) panels from buttons in the board toolbar, and yv remembers your choice.

- [#37](https://github.com/lakshmaji/yv/pull/37) [`2ff9d4a`](https://github.com/lakshmaji/yv/commit/2ff9d4a90f7b00b37dddfb048fd6f5661bff82da) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Draw your own logos and icons in the Board tab. The new Designs panel opens a canvas with a pen, text, select and eraser tools, colours, a background, undo and live icon-size previews. Designs are saved as strokes and text, so you can reopen and change them. Use a design as a component's picture, and every box drawn from that component updates when you redraw it.

- [#42](https://github.com/lakshmaji/yv/pull/42) [`de64794`](https://github.com/lakshmaji/yv/commit/de647944ad00aa1ac30af7bd286b3d14247803b6) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: a "Clients & devices" group in the palette — desktop computer, web browser, Android phone, tablet, iPad and payment terminal — and a Person drawn as a line-art user. The icons are yv's own line art.

- [#49](https://github.com/lakshmaji/yv/pull/49) [`64ccf93`](https://github.com/lakshmaji/yv/commit/64ccf938ea359137d855b0517140474fb53a2e71) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Expand a box in place on the Board tab. In the level view, right-click a box that has something inside it (or Control-click on a Mac) and choose **Expand**: it opens where it is, showing its children as they sit on their own level, and the boxes beyond it move aside to make room. Expand as many boxes as you like, one at a time, including boxes inside an open one, and right-click again to collapse. Arrows go to the child they really end at. In Edit mode you can drag and connect the children as you would on their own level. What is expanded is not saved, and the bird's-eye view is unchanged.

- [#36](https://github.com/lakshmaji/yv/pull/36) [`daac004`](https://github.com/lakshmaji/yv/commit/daac00459468cc21bbd2a430ec97c16c7d412d23) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board components now show their real icons — S3, Cognito, ALB and the rest — and the palette groups them by provider and category, with AWS in its own group. Each board can switch between cards and icon-only boxes, like an architecture diagram. You can also make your own components under **My components**: give one a name, a kind, your own picture (SVG, PNG, JPEG or WebP) and the behaviour it starts with, and it places, draws and replays like a built-in one. Your components are kept in yv's folder on your computer. When you export a board that uses them, yv warns you that the pictures stay behind. Bundled icons come with their licences in `NOTICE.md`.

- [#45](https://github.com/lakshmaji/yv/pull/45) [`4fbc873`](https://github.com/lakshmaji/yv/commit/4fbc8739a02ac9692d629871e3c29d21e49aba04) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: colour your boxes. "Use fill colour" in the toolbar fills every component with its own colour (its badge's); containers and icon style stay unfilled. Selecting a box opens a floating panel at the canvas's left, Excalidraw style, whose stroke and background swatches and picker for any colour override that one box. Text stays readable on light fills. Board files gain the board's `fillComponents` and an element's `fill` and `stroke`.

- [#39](https://github.com/lakshmaji/yv/pull/39) [`114beba`](https://github.com/lakshmaji/yv/commit/114bebaa32548b953c39d170fb02c30a026e09ce) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: NATS in the component catalog, consumer groups on fan-out subscribers (members of one group share each message, like a NATS queue group), and replays that show consumers working in parallel.

- [#43](https://github.com/lakshmaji/yv/pull/43) [`879358f`](https://github.com/lakshmaji/yv/commit/879358feb64ed176a82d90f827dfe13e98455953) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: two new palette groups. **Kubernetes** has a component for each object — pod, deployment, replicaset, statefulset, daemonset, job, cronjob, autoscaler, service, ingress, endpoints, network policy, configmap, secret, volumes and claims, storage class, namespace, nodes, API server, CRD, service account, role and role binding — each with its Kubernetes icon. **Tech stack** has languages (Go, HTML, CSS, JavaScript, TypeScript, Python, Java, Kotlin, Swift, C#, C, C++, Rust, Ruby, PHP, Dart, Scala, Elixir), runtimes and frameworks (Node.js, Deno, Bun, .NET, React, Vue, Angular, Svelte, Solid, Next.js, Django, Flask, FastAPI, Spring, Laravel, Express, NestJS, Flutter, GraphQL) and MySQL, MongoDB and SQLite, with their logos.

- [#34](https://github.com/lakshmaji/yv/pull/34) [`d6c98d0`](https://github.com/lakshmaji/yv/commit/d6c98d0dd0b31c38425e056a1fb177c5b4e25f1c) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Add **yv board**, a second tab (`⌘2`) for designing systems as C4 models and replaying requests through them. Open a board on its top level and click down through containers and components to code; build from prebuilt AWS and generic components; attach transforms to the board, any box, any connection or any workflow; then run a workflow and step through it packet by packet with play, pause, step back and forward, scrubbing and a packet diff at every hop. Boards are stored in an embedded Postgres (PGlite) and export to and import from YAML ([format](https://github.com/lakshmaji/yv/blob/main/docs/board.md)).

### Patch Changes

- [#51](https://github.com/lakshmaji/yv/pull/51) [`36d7e75`](https://github.com/lakshmaji/yv/commit/36d7e7570d466fd0e1be7afcbedd5e5316d2dcd4) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: in the bird's-eye view, boxes and frames now drag up and left as freely as right and down. Drag a component past the top or left edge of its frame and the frame grows that way to hold it; a top-level frame can go above or left of the rest of the board. Board files accept a negative `birdsEye` position.

- [#44](https://github.com/lakshmaji/yv/pull/44) [`5a18435`](https://github.com/lakshmaji/yv/commit/5a184350418f96c2447064e066f84f3b7178e2e6) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: cards no longer print their C4 level ("COMPONENT", "CONTAINER") beside the icon, which took room and read like part of the name. The level is in the inspector, as a badge at the top, and in the card's tooltip.

- [#47](https://github.com/lakshmaji/yv/pull/47) [`bc1415a`](https://github.com/lakshmaji/yv/commit/bc1415a5ee5f8790dc7af27269494a2bdd513ec8) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board fixes from review:
  - Folding a Board panel no longer touches your other settings, and saving Settings keeps your folded panels.
  - An older build that can't open your boards now moves the file aside before saving, rather than replacing it.
  - A board file with a key this build doesn't know is now refused, rather than imported with that key dropped.
  - Big boards arrange, route and replay much faster.
  - In bird's-eye view, a dragged or dropped box stays under the pointer.
  - Escape cancels an arrow being drawn.
  - Space presses the focused button instead of toggling replay.
  - An arrow's corners and ends can be moved from the keyboard.
  - Each use of a colour picker is now one undo step.
  - Secondary text on a filled box stays readable.
  - The toolbar and the arrow panel fit small windows.

## 0.5.0

### Minor Changes

- [#21](https://github.com/lakshmaji/yv/pull/21) [`aa8444c`](https://github.com/lakshmaji/yv/commit/aa8444cf6717f8345e0a11073bf9ef31ed1024bd) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Add optional Sentry-backed crash and error reporting, off by default and only enabled in release builds where the DSN secret is configured. Background goroutines and the frontend render tree now recover from panics/crashes instead of taking the whole app down silently.

## 0.4.0

### Minor Changes

- [#20](https://github.com/lakshmaji/yv/pull/20) [`6b1481d`](https://github.com/lakshmaji/yv/commit/6b1481d64279b2f27ef9c018624a6bbe2306b412) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Add an optional markdown description to commands, editable in the edit modal and readable from a preview icon on the row.

### Patch Changes

- [#18](https://github.com/lakshmaji/yv/pull/18) [`300f632`](https://github.com/lakshmaji/yv/commit/300f632a333ed0e0a3c667e07077d837af11323c) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Windows updates now install themselves.

  The updater could always replace a running `yv.exe` — rename it aside, unpack the
  release zip over the install directory, relaunch, sweep the leftover on the next
  launch. It never got to: the installer put yv in Program Files, the app runs
  unelevated, and so the check that yv can write to its own directory failed. The
  update dialog reported that honestly and offered the releases page instead, which
  is the screen every Windows user has been seeing.

  The installer is now per-user — `%LOCALAPPDATA%\Programs\yv`, no UAC prompt, its
  Add/Remove Programs entry under `HKCU`. That directory is writable by the account
  that runs yv, so the dialog offers Download and Restart like every other platform.

  Run the new installer once; updates after that are in-app.

## 0.3.0

### Minor Changes

- [#11](https://github.com/lakshmaji/yv/pull/11) [`2602e2f`](https://github.com/lakshmaji/yv/commit/2602e2f0cd96a33ae02be0ebaf760992e7d07ab3) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Commit a `yv.yaml` to a repository and yv can find it.

  Export is now YAML only, and writes `yv.yaml` by default — a file meant to live at a
  repo root rather than sit in a downloads folder. Point yv at the folder your code
  lives in (Settings → Project scanning) and it searches the sub-folders in the
  background, skipping dependency trees and build output, then asks about any config
  that is new or has changed since you last answered.

  Importing a config whose `id` matches a project you already have **replaces** it, so
  pulling a colleague's change gives you their command list including what they removed.
  Nothing is imported without you agreeing, and the review dialog shows every command in
  the file — including pre- and post-hooks — before you do. Importing never runs
  anything. Every import is recorded in a history you can read from the same dialog.

  The format is documented in [docs/yv-yaml.md](./docs/yv-yaml.md).

  Also fixes three pre-existing defects found on the way: `projects.json` and
  `settings.json` were written non-atomically, so a crash mid-write could lose every
  project; concurrent updates to `projects.json` were not serialised, so two saves could
  discard one another; and the peer-discovery node raced on its context when discovery
  was stopped and restarted.

  Files written by older versions still import — their lowercased keys are read as
  before.

## 0.2.2

### Patch Changes

- [#6](https://github.com/lakshmaji/yv/pull/6) [`1fe6a20`](https://github.com/lakshmaji/yv/commit/1fe6a205fe8b51f9d60ff09f006f954daa6cfadf) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Fixed device discovery on macOS, which stopped finding anything after 0.2.0.

  The macOS app bundle had picked up a `NSBonjourServices` entry naming the wrong
  kind of service. That key restricts an app to the service types it lists, so an
  entry that matches nothing stops the app announcing itself and browsing for
  others — in both directions, which is why a Mac and a Linux machine that used to
  find each other went quiet at the same moment.

  Reverted along with the rest of the change it shipped in: the Windows installer
  no longer adds firewall rules, and the "found, but not reachable" wording in the
  no-devices dialog is gone for now. The firewall diagnosis those were built on was
  never actually measured, and on the affected Mac the firewall was switched off
  the whole time.

## 0.2.1

### Patch Changes

- [#4](https://github.com/lakshmaji/yv/pull/4) [`c9a6148`](https://github.com/lakshmaji/yv/commit/c9a6148d20c3165a772634e5724c9c433a4a4727) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Fix releases publishing no installers.

  `v0.2.0` was a bare tag: the DMG, Windows installer, `.deb` and AppImage were all
  built, but nothing ever attached them. The tag was pushed with the automatic
  `GITHUB_TOKEN`, and GitHub suppresses workflow triggers for that token, so the
  build workflow never saw the tag — and the job that pushed it exited 0, so the
  failure was invisible.

  Tagging now runs through `changesets/action` with a `RELEASE_TOKEN`, which also
  opens the Release with the changelog entry as its body; the build workflow uploads
  the installers onto it. The hand-rolled versioning shell and both `workflow_dispatch`
  triggers are gone.

## 0.2.0

### Minor Changes

- [#1](https://github.com/lakshmaji/yv/pull/1) [`075bc10`](https://github.com/lakshmaji/yv/commit/075bc107f9c350f5845f9677cb307fa6fbacc462) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Proper installers, and a fix for device sharing between machines that both
  have a firewall.

  **Windows now has an installer.** It puts yv in Program Files with a
  Start-menu entry and an uninstaller, installs the WebView2 runtime if it is
  missing (without which the app started and died with no window), and allows
  yv through Windows Firewall on private networks. The portable `.zip` is
  still there for anyone who would rather not install anything.

  **The macOS disk image now shows what to do with it** — yv beside an
  Applications shortcut, so it gets dragged somewhere it can update itself
  from. Opening it and double-clicking used to run yv off the disk image,
  which then refused every update.

  **Device sharing works between two firewalled machines.** Sharing needs to
  accept incoming connections, and two computers that both block them could
  find each other and never connect — each worked fine against a third
  machine, which made it look like one of them was broken. When it still
  cannot connect, the Discovery view now says so and names the fix, instead of
  reporting an empty network.

  The app icon is no longer the stock Wails placeholder, and on Windows the
  Help and View menus show real shortcut names instead of `Ctrl+OEM2`.

- [`1a2f554`](https://github.com/lakshmaji/yv/commit/1a2f5542e02a8374de960c4b957cc37f1a19d971) Thanks [@lakshmaji](https://github.com/lakshmaji)! - yv can now update itself. It checks GitHub for new releases, verifies the
  download against an RSA signature before trusting it, and installs it — on
  macOS, Windows, and the Linux AppImage. Package installs are told to use
  their package manager rather than offered a download that would not apply.

  Check from Help → Check for Updates…, or from About. A quiet check also runs
  a few seconds after launch and only speaks up when there is something to say.

- [`a9a3957`](https://github.com/lakshmaji/yv/commit/a9a39574b445b7f80b5cf018cf29ad9550318ca4) Thanks [@lakshmaji](https://github.com/lakshmaji)! - About now shows which version you are running. A build that skipped the
  Makefile reports `dev`, which is the honest answer rather than a blank.
