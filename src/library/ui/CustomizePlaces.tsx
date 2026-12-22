// Inside the Customize sheet: the places as a list to put in order, and the
// icons to choose from. A place moves by its handle, dragged or with the
// arrow keys; the order is saved on release.
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { Place } from "../places";
import { Icon, type IconName } from "../../ui/Icon";
import { PLACE_ICONS, placeIcon } from "./placeIcons";

function moved(ids: string[], id: string, to: number): string[] {
  const rest = ids.filter((x) => x !== id);
  rest.splice(to, 0, id);
  return rest;
}

export function PlaceList({
  places,
  onOrder,
  onOptions,
}: {
  places: Place[];
  onOrder: (ids: string[]) => void;
  onOptions: (place: Place) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  /** The place being dragged, and the order it has made so far. */
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);
  const handled = useRef<HTMLElement | null>(null);
  const saved = places.map((p) => p.id);
  const ids = drag?.ids ?? saved;

  // Moving a row in the page drops its focus, so the next arrow key would
  // go nowhere.
  const order = ids.join();
  useLayoutEffect(() => handled.current?.focus(), [order]);

  const start = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0) return;
    // Captured by the list: the handle itself moves in the page.
    list.current?.setPointerCapture(e.pointerId);
    setDrag({ id, ids: saved });
  };
  const move = (e: PointerEvent) => {
    if (!drag || !list.current) return;
    const { top, height } = list.current.getBoundingClientRect();
    const row = Math.floor(((e.clientY - top) / height) * ids.length);
    const to = Math.min(ids.length - 1, Math.max(0, row));
    if (ids.indexOf(drag.id) !== to)
      setDrag({ ...drag, ids: moved(ids, drag.id, to) });
  };
  const drop = () => {
    if (!drag) return;
    setDrag(null);
    if (drag.ids.join() !== saved.join()) onOrder(drag.ids);
  };
  const arrow = (e: KeyboardEvent<HTMLElement>, id: string) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = ids.indexOf(id) + step;
    if (to < 0 || to >= ids.length) return;
    handled.current = e.currentTarget;
    onOrder(moved(ids, id, to));
  };

  return (
    <ul
      ref={list}
      className="customize-list"
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={() => setDrag(null)}
    >
      {ids.map((id, i) => {
        const place = places.find((p) => p.id === id);
        if (!place) return null;
        return (
          <li key={id} data-dragged={drag?.id === id || undefined}>
            <button
              className="icon-btn customize-grip"
              aria-label={`Move ${place.name}, ${i + 1} of ${ids.length}`}
              title="Drag, or use the arrow keys"
              onPointerDown={(e) => start(e, id)}
              onKeyDown={(e) => arrow(e, id)}
              onBlur={() => (handled.current = null)}
            >
              <Icon name="grip" />
            </button>
            <button
              className="customize-place"
              aria-label={`Options for ${place.name}`}
              onClick={() => onOptions(place)}
            >
              <Icon name={placeIcon(place)} />
              <span className="side-label">{place.name}</span>
              <Icon name="more" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function IconChoice({
  current,
  onIcon,
}: {
  current: IconName;
  onIcon: (name: IconName) => void;
}) {
  return (
    <div className="place-icons">
      {PLACE_ICONS.map(({ name, label }) => (
        <button
          key={name}
          className="icon-btn"
          aria-label={label}
          title={label}
          aria-pressed={name === current}
          onClick={() => onIcon(name)}
        >
          <Icon name={name} size={24} />
        </button>
      ))}
    </div>
  );
}
