// The Board tab of the desktop app: the board on its Go host, with the folded
// panels kept in settings. Loaded lazily the first time the tab is opened, so
// the command runner never pays for PGlite's WASM.
import { appSettings, setAppSettings } from '../../store';
import { go } from '../../wails';
import BoardMount from './BoardMount';
import { requireOk, settingsPanels } from './panels';

export default function BoardView(p: { active: () => boolean }) {
  // Folded panels are a preference, so they live in settings.json with the rest.
  const panels = settingsPanels(
    () => appSettings().boardCollapsed,
    (boardCollapsed) => setAppSettings({ ...appSettings(), boardCollapsed }),
    // Only the folded panels: a whole-settings write from here would replay
    // this webview's snapshot over the user's metrics choice.
    requireOk((sides) => go.SaveBoardCollapsed(sides)),
  );
  return <BoardMount host={go} panels={panels} active={p.active} />;
}
