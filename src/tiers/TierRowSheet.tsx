// What a tap on a row's name opens: its name and its colour.
import { NameForm } from "../library/ui/GroupSheets";
import { Icon } from "../ui/Icon";
import { Sheet } from "../ui/Sheet";
import { COLOUR_NAMES, tierColour } from "./colours";
import { MAX_ROW_NAME, type TierRow } from "./tiers";

export function TierRowSheet({
  row,
  leaving,
  onChange,
  onClose,
}: {
  row: TierRow;
  leaving: boolean;
  /** Gets only what was changed. */
  onChange: (change: { name?: string; colour?: number }) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={`Row ${row.name}`} onClose={onClose} leaving={leaving}>
      {/* Not focused: a phone's keyboard would cover the colours. */}
      <NameForm
        kind="row"
        initial={row.name}
        action="Rename"
        maxLength={MAX_ROW_NAME}
        autoFocus={false}
        onName={(name) => {
          onClose();
          onChange({ name });
        }}
      />
      <div className="tier-colours" role="group" aria-label="Colour">
        {COLOUR_NAMES.map((name, i) => {
          const colour = i + 1;
          const chosen = colour === row.colour;
          return (
            <button
              key={name}
              style={tierColour(colour)}
              aria-label={name}
              title={name}
              aria-pressed={chosen}
              onClick={() => !chosen && onChange({ colour })}
            >
              {chosen && <Icon name="check" size={22} />}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
