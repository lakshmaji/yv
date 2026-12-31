// The Settings section for the bar along the bottom.
import Checkbox from '../Checkbox';

export default function StatusBarSetting(p: { shown: boolean; onChange: (shown: boolean) => void }) {
  return (
    <div class="settings-section">
      <div class="settings-section-title">Status bar</div>
      <label class="settings-row settings-toggle">
        <div class="settings-row-main">
          <div class="settings-row-label">Show the status bar</div>
          <div class="settings-row-hint">
            Memory and CPU use along the bottom. While it is hidden yv stops measuring, and running
            commands show no figures either, unless usage metrics are being collected.
          </div>
        </div>
        <Checkbox checked={p.shown} onChange={(e) => p.onChange(e.currentTarget.checked)} />
      </label>
    </div>
  );
}
