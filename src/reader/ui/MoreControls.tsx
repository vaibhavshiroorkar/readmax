// The less common reader options. The reader's sheets keep them under More;
// the Settings page shows the same controls.
import type { ReactNode } from "react";
import { isAndroid } from "../../ui/platform";
import { RANGES } from "../settings/settings";
import { Choices, SettingToggle, Slider, type ControlProps } from "./controls";

/** Closed at first, at the end of a sheet. `hint` names what is inside. */
export function SheetMore({
  hint,
  children,
}: {
  hint: string;
  children: ReactNode;
}) {
  return (
    <details
      className="sheet-more"
      // Its rows open below the edge of a full sheet: bring them up.
      onToggle={(e) =>
        e.currentTarget.open &&
        e.currentTarget.scrollIntoView({ block: "start" })
      }
    >
      <summary>
        More <small>{hint}</small>
      </summary>
      {children}
    </details>
  );
}

export function HyphenationControl(props: ControlProps) {
  return (
    <SettingToggle
      {...props}
      setting="hyphenate"
      label="Hyphenation"
      note="Break long words at the end of a line"
    />
  );
}

/** Weight, indent and the spacings of books that reflow. */
export function SpacingControls(props: ControlProps) {
  const { settings, onChange } = props;
  return (
    <>
      <p className="sheet-label">Text weight</p>
      <Choices
        {...props}
        setting="fontWeight"
        options={[
          [400, "Normal"],
          [500, "Medium"],
          [600, "Bold"],
        ]}
      />
      <p className="sheet-label">First line indent</p>
      <Choices
        {...props}
        setting="indent"
        options={[
          ["book", "Book's own"],
          ["none", "No indent"],
          ["indent", "Indent"],
        ]}
      />
      <p className="sheet-label">Paragraph space</p>
      <Choices
        {...props}
        setting="paragraphSpacing"
        options={[
          ["book", "Book's"],
          ["none", "None"],
          ["small", "Small"],
          ["large", "Large"],
        ]}
      />
      <Slider
        label="Word spacing"
        value={settings.wordSpacing}
        range={RANGES.wordSpacing}
        shown={settings.wordSpacing ? `+${settings.wordSpacing}%` : "Book's"}
        onChange={(v) => onChange({ ...settings, wordSpacing: v })}
      />
      <Slider
        label="Letter spacing"
        value={settings.letterSpacing}
        range={RANGES.letterSpacing}
        shown={
          settings.letterSpacing ? `+${settings.letterSpacing}%` : "Book's"
        }
        onChange={(v) => onChange({ ...settings, letterSpacing: v })}
      />
    </>
  );
}

/** What a tap does, and whether pages slide. */
export function TurnControls(props: ControlProps) {
  return (
    <>
      <p className="sheet-label">Taps on the page</p>
      <Choices
        {...props}
        setting="tapZones"
        options={[
          ["sides", "Left goes back"],
          ["forward", "Both forward"],
          ["off", "Swipe only"],
        ]}
      />
      <p className="settings-note">The middle of the page shows the bars.</p>
      <SettingToggle
        {...props}
        setting="animate"
        label="Page turn animation"
        note="Off on e-ink screens"
      />
    </>
  );
}

/** What the line under the page shows. A PDF or comic has no chapter time,
 *  so its sheet leaves those two out. */
export function StatusControls({
  fixedLayout = false,
  ...props
}: ControlProps & { fixedLayout?: boolean }) {
  return (
    <>
      {!fixedLayout && (
        <>
          <SettingToggle {...props} setting="statusChapter" label="Chapter" />
          <SettingToggle
            {...props}
            setting="statusTimeLeft"
            label="Time left in the chapter"
          />
        </>
      )}
      <SettingToggle
        {...props}
        setting="statusProgress"
        label="Progress"
        note="Percent read, or the page in a PDF"
      />
      <SettingToggle {...props} setting="statusClock" label="Clock" />
    </>
  );
}

/** Android only; renders nothing elsewhere. */
export function KeepAwakeControl(props: ControlProps) {
  if (!isAndroid) return null;
  return (
    <SettingToggle
      {...props}
      setting="keepAwake"
      label="Keep the screen on while reading"
    />
  );
}

/** Pages of a book that reflows, side by side. */
export function ColumnControls(props: ControlProps) {
  return (
    <>
      <p className="sheet-label">Columns</p>
      <Choices
        {...props}
        setting="columns"
        options={[
          ["auto", "Auto"],
          ["one", "One"],
          ["two", "Two"],
        ]}
      />
    </>
  );
}

export function DarkPagesControl(props: ControlProps) {
  return (
    <SettingToggle
      {...props}
      setting="darkPages"
      label="Dark PDF pages"
      note="With the Dark and Black themes. Photos look like negatives, and colours shift."
    />
  );
}
