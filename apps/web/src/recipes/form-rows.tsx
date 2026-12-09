import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { FieldError, TextField } from "../pieces/text-field.tsx";
import { createRowDrag, type DragEnd } from "./row-drag.ts";
import {
  addRow,
  type IngredientValues,
  type MenuItem,
  menuItems,
  menuKeys,
  moveRow,
  positionText,
  type Row,
  type RowKind,
  readRows,
  removeRow,
  type StepValues,
  spareRows,
  startingRows,
} from "./row-order.ts";

// The recipe form's ingredients and steps (DESIGN.md, section 10, the form).
//
// The server renders the form with no JavaScript: every row, the spare ones
// included, each with its "Nº". With scripts, CSS hides from the first paint
// the "Nº" boxes and the spare rows, and shows the handles and "Añadir"
// (the `scripting` variants, app.css). React hydrates that markup as it is,
// then an effect switches the list to its state: it reads what the page
// holds, typed text included, drops the spare rows, and from then on posts
// the rows numbered by their place on screen, with no "Nº" (row-order.ts).
// The rows keep their first render's keys and the "Nº" box keeps its slot,
// so no field the person is typing in is remounted.
//
// A row moves from its handle's menu, or by dragging the handle; while it is
// dragged the order in React doesn't change, since moving the handle's node
// in the document would release its pointer capture: the other rows only
// slide aside, and the order is committed when the row is let go.

type Focus =
  | { to: "field" | "handle"; key: string }
  | { to: "menu"; item: MenuItem }
  | { to: "add" };

type Shared = {
  messages: Messages;
  readOnly: boolean;
  // The error on a field, and whether it takes the focus, by its name.
  on: (name: string) => string | undefined;
  focus: (name: string) => boolean;
};

export function IngredientRows({
  initial,
  ...shared
}: Shared & { initial: { order: string; values: IngredientValues }[] }) {
  const { messages, readOnly, on, focus } = shared;
  return (
    <RowList
      kind="ingredient"
      separated
      {...shared}
      initial={initial}
      empty={{ quantity: "", unit: "", name: "" }}
      item={messages.recipeFormIngredient}
      move={messages.recipeFormMoveIngredient}
      add={messages.recipeFormAddIngredient}
      fields={(i, values, legend, lifted) => (
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex gap-2">
            <div className="w-25 shrink-0">
              <TextField
                label={messages.recipeFormQuantity}
                row={{ legend }}
                name={`ingredient-quantity-${i}`}
                raised={lifted}
                type="text"
                readOnly={readOnly}
                defaultValue={values.quantity}
              />
            </div>
            <div className="min-w-0 flex-1">
              <TextField
                label={messages.recipeFormUnit}
                row={{ legend }}
                name={`ingredient-unit-${i}`}
                raised={lifted}
                type="text"
                readOnly={readOnly}
                defaultValue={values.unit}
              />
            </div>
          </div>
          <TextField
            label={messages.recipeFormIngredient}
            row={{ legend }}
            name={`ingredient-name-${i}`}
            raised={lifted}
            type="text"
            readOnly={readOnly}
            defaultValue={values.name}
            error={on(`ingredient-name-${i}`)}
            autoFocus={focus(`ingredient-name-${i}`)}
          />
        </div>
      )}
    />
  );
}

export function StepRows({
  initial,
  ...shared
}: Shared & { initial: { order: string; values: StepValues }[] }) {
  const { messages, readOnly, on } = shared;
  return (
    <RowList
      kind="step"
      {...shared}
      initial={initial}
      empty={{ text: "" }}
      item={messages.recipeFormStep}
      move={messages.recipeFormMoveStep}
      add={messages.recipeFormAddStep}
      fields={(i, values, legend) => (
        <div className="min-w-0 flex-1">
          <StepText
            labelledBy={legend}
            name={`step-text-${i}`}
            defaultValue={values.text}
            error={on(`step-text-${i}`)}
            readOnly={readOnly}
          />
        </div>
      )}
    />
  );
}

// A step's text: a text area, which no shared piece has yet, named by its
// row's legend; the same hint and error tie as TextField.
function StepText({
  labelledBy,
  name,
  defaultValue,
  error,
  readOnly,
}: {
  labelledBy: string;
  name: string;
  defaultValue: string;
  error: string | undefined;
  readOnly: boolean;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex w-full flex-col gap-2">
      <textarea
        id={id}
        name={name}
        defaultValue={defaultValue}
        rows={3}
        readOnly={readOnly}
        aria-labelledby={labelledBy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        // biome-ignore lint/a11y/noAutofocus: only a field with an error is given the focus, after its form was sent, so a screen reader reads the field with its error.
        autoFocus={error !== undefined}
        className="w-full rounded-card border-2 border-border-control bg-surface-raised px-5 py-3 text-body text-text aria-invalid:border-danger read-only:border-border read-only:text-text-muted"
      />
      {error && <FieldError id={errorId} text={error} />}
    </div>
  );
}

// The duration and easing of a movement, from the tokens: 0s under reduced
// motion, so what moves with them jumps instead.
function motion(): { duration: number; easing: string } {
  const style = getComputedStyle(document.documentElement);
  const raw = style.getPropertyValue("--transition-duration-base").trim();
  const duration = raw.endsWith("ms") ? Number.parseFloat(raw) : Number.parseFloat(raw) * 1000;
  return {
    duration: Number.isFinite(duration) ? duration : 0,
    easing: style.getPropertyValue("--ease-standard").trim() || "ease",
  };
}

type Drag = {
  key: string;
  from: number;
  control: ReturnType<typeof createRowDrag>;
  row: HTMLElement;
  // Where on the row it was taken, and where the pointer is now.
  offset: number;
  y: number;
  // Past the 6 px that make a press a drag.
  started: boolean;
};

function RowList<V extends IngredientValues | StepValues>({
  kind,
  messages,
  readOnly,
  initial,
  empty,
  item,
  move,
  add,
  fields,
  separated = false,
}: Shared & {
  kind: RowKind;
  // A 2 px line between one row and the next: the ingredients have it.
  separated?: boolean;
  initial: { order: string; values: V }[];
  empty: V;
  item: string;
  move: string;
  add: string;
  // `lifted`: the row is in the hand, a card, so its fields sit on one.
  fields: (index: number, values: V, legend: string, lifted: boolean) => ReactNode;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const menuRefs = useRef<Partial<Record<MenuItem, HTMLButtonElement | null>>>({});
  const [rows, setRows] = useState<Row<V>[]>(() =>
    initial.map((row, i) => ({ key: `${kind}-${i}`, values: row.values })),
  );
  const [enhanced, setEnhanced] = useState(false);
  const [menu, setMenu] = useState<{ key: string; item: MenuItem } | null>(null);
  const [dragging, setDragging] = useState<{ key: string; over: boolean } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pending = useRef<Focus | null>(null);
  const added = useRef(0);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  // The rows' places on screen before a change, for the slide after it.
  const before = useRef<Map<string, number> | null>(null);
  const spare = spareRows(initial.map((row) => row.values));
  const legendOf = (key: string) => `${id}-${key}`;

  // The switch, once hydrated: what the page holds now decides the spare rows.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const read = (name: string) =>
      element.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value ??
      "";
    const current = (
      kind === "ingredient"
        ? readRows("ingredient", initial.length, read)
        : readRows("step", initial.length, read)
    ) as V[];
    setRows((rows) =>
      startingRows(
        kind,
        rows.map((row, i) => ({ key: row.key, values: current[i] ?? row.values })),
      ),
    );
    setEnhanced(true);
  }, []);

  const rowElements = () => [
    ...(list.current?.querySelectorAll<HTMLElement>(":scope > [data-row-key]") ?? []),
  ];
  const snapshot = () => {
    before.current = new Map(
      rowElements().map((element) => [
        element.dataset.rowKey ?? "",
        element.getBoundingClientRect().top,
      ]),
    );
  };

  // After a change of order, each row slides from where it was to its new
  // place, and anything a drag left on it is cleared.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was) return;
    const { duration, easing } = motion();
    for (const element of rowElements()) {
      element.style.transition = "none";
      element.style.transform = "";
      const from = was.get(element.dataset.rowKey ?? "");
      if (from === undefined) continue;
      const delta = from - element.getBoundingClientRect().top;
      if (delta !== 0 && duration > 0) {
        element.animate([{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }], {
          duration,
          easing,
        });
      }
      element.style.transition = "";
    }
  }, [rows]);

  // The focus a change asked for, once the page shows it.
  useEffect(() => {
    const target = pending.current;
    if (!target) return;
    pending.current = null;
    if (target.to === "add") {
      addButton.current?.focus();
      return;
    }
    if (target.to === "menu") {
      const button = menuRefs.current[target.item];
      button?.focus();
      button?.parentElement?.scrollIntoView({ block: "nearest" });
      return;
    }
    const row = list.current?.querySelector(`[data-row-key="${target.key}"]`);
    const element =
      target.to === "field"
        ? row?.querySelector<HTMLElement>("input:not([type=hidden]), textarea")
        : row?.querySelector<HTMLElement>("[data-row-handle]");
    element?.focus();
  });

  // The row in the hand follows the pointer; the others slide aside.
  const follow = () => {
    const current = drag.current;
    const element = list.current;
    if (!current || !element) return;
    const natural = element.getBoundingClientRect().top + current.row.offsetTop;
    current.row.style.transform = `translateY(${current.y - current.offset - natural}px)`;
  };
  const slideAside = (from: number, to: number, height: number) => {
    rowElements().forEach((element, j) => {
      if (j === from) return;
      const shift =
        from < to && j > from && j <= to ? -height : to < from && j >= to && j < from ? height : 0;
      element.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  };
  const finish = () => {
    const current = drag.current;
    drag.current = null;
    list.current?.closest("form")?.removeAttribute("data-dragging");
    setDragging(null);
    if (!current) return;
    for (const element of rowElements()) {
      if (element !== current.row) element.style.transition = "";
    }
  };
  const end = (current: Drag, result: DragEnd) => {
    snapshot();
    const total = rows.length;
    if (result.kind === "remove") {
      const left = removeRow(rows, current.from);
      setRows(left.rows);
      pending.current =
        left.focus === "add"
          ? { to: "add" }
          : { to: "handle", key: left.rows[left.focus]?.key ?? "" };
    } else if (result.kind === "keep") {
      setRows(moveRow(rows, current.from, result.to));
      pending.current = { to: "handle", key: current.key };
      if (result.to !== current.from) {
        setAnnouncement(positionText(messages, kind, current.from + 1, result.to + 1, total));
      }
    } else {
      // Put back: the order in React never changed, so only the slide does.
      setRows([...rows]);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, key: string) => {
    if (event.button !== 0 || readOnly || !enhanced) return;
    // A new press starts clean, whatever an earlier drag left.
    suppressClick.current = false;
    const handle = event.currentTarget;
    const row = handle.closest<HTMLElement>("[data-row-key]");
    const element = list.current;
    if (!row || !element) return;
    handle.setPointerCapture(event.pointerId);
    const from = rows.findIndex((r) => r.key === key);
    const gap = Number.parseFloat(getComputedStyle(element).rowGap) || 0;
    const height = row.offsetHeight + gap;
    const control = createRowDrag({
      from,
      rowRects: () => {
        const top = element.getBoundingClientRect().top;
        return rowElements().map((r) => ({
          top: top + r.offsetTop,
          bottom: top + r.offsetTop + r.offsetHeight,
        }));
      },
      removeZone: () => zone.current?.getBoundingClientRect() ?? null,
      viewportHeight: () => window.innerHeight,
      scrollBy: (dy) => {
        window.scrollBy(0, dy);
        follow();
      },
      frame: (run) => {
        const id = requestAnimationFrame(run);
        return () => cancelAnimationFrame(id);
      },
      onStart: () => {
        if (drag.current) drag.current.started = true;
        setMenu(null);
        setDragging({ key, over: false });
        element.closest("form")?.setAttribute("data-dragging", "");
        const { duration, easing } = motion();
        for (const other of rowElements()) {
          other.style.transition = other === row ? "none" : `transform ${duration}ms ${easing}`;
        }
      },
      onPlace: (to) => slideAside(from, to, height),
      onOver: (over) => setDragging((now) => (now ? { ...now, over } : now)),
      onEnd: (result) => {
        const current = drag.current;
        if (current) end(current, result);
      },
    });
    drag.current = {
      key,
      from,
      control,
      row,
      offset: event.clientY - row.getBoundingClientRect().top,
      y: event.clientY,
      started: false,
    };
    control.down({ x: event.clientX, y: event.clientY });
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    current.y = event.clientY;
    current.control.move({ x: event.clientX, y: event.clientY });
    if (current.started) follow();
  };
  // The browser sends a click after the pointer is let go: after a drag,
  // or a drag put back with Escape, it isn't a tap and opens no menu.
  const afterDrag = (was: "tap" | "drag" | undefined) => {
    if (was !== "drag") return;
    suppressClick.current = true;
    requestAnimationFrame(() => {
      suppressClick.current = false;
    });
  };
  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    afterDrag(current.control.up({ x: event.clientX, y: event.clientY }));
    finish();
  };
  const onPointerCancel = () => {
    afterDrag(drag.current?.control.cancel());
    finish();
  };
  // Escape puts a dragged row back where it was picked up. The pointer is
  // still down, so the click its release sends comes after this frame:
  // the flag stays set until that click clears it.
  useEffect(() => {
    if (!dragging) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (drag.current?.control.cancel() === "drag") suppressClick.current = true;
      finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const openMenu = (key: string, index: number) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (menu?.key === key) {
      setMenu(null);
      return;
    }
    const first = menuItems(index, rows.length)[0] ?? "remove";
    setMenu({ key, item: first });
    pending.current = { to: "menu", item: first };
  };
  const choose = (index: number, choice: MenuItem) => {
    const key = rows[index]?.key ?? "";
    snapshot();
    if (choice === "remove") {
      const left = removeRow(rows, index);
      setRows(left.rows);
      setMenu(null);
      pending.current =
        left.focus === "add"
          ? { to: "add" }
          : { to: "handle", key: left.rows[left.focus]?.key ?? "" };
      return;
    }
    const to = choice === "up" ? index - 1 : index + 1;
    setRows(moveRow(rows, index, to));
    setAnnouncement(positionText(messages, kind, index + 1, to + 1, rows.length));
    // The menu stays open on the moved row, on the same item where it is
    // still offered, so a row can be moved several places in a row.
    const items = menuItems(to, rows.length);
    const keep = items.includes(choice) ? choice : (items[0] ?? "remove");
    setMenu({ key, item: keep });
    pending.current = { to: "menu", item: keep };
  };
  const onMenuKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!menu) return;
    const items = menuItems(index, rows.length);
    const next = menuKeys(event.key, items.indexOf(menu.item), items.length);
    if (next === undefined) return;
    event.preventDefault();
    if (next === "close") {
      setMenu(null);
      pending.current = { to: "handle", key: menu.key };
      return;
    }
    const chosen = items[next] ?? "remove";
    setMenu({ key: menu.key, item: chosen });
    pending.current = { to: "menu", item: chosen };
  };
  // The menu closes when the focus moves to something outside it and its
  // handle, as Tab does. A blur with nowhere to go closes nothing: Safari
  // doesn't focus a clicked button (MDN, <button>, "Clicking and focus"), so
  // a click on "Bajar" blurs the menu with no new focus, and closing there
  // would unmount the button before its click lands. A pointer pressed
  // outside the menu and its handle closes it instead (below).
  const onMenuBlur = (event: FocusEvent<HTMLDivElement>, key: string) => {
    const next = event.relatedTarget as Node | null;
    if (!next || event.currentTarget.contains(next)) return;
    const handle = list.current?.querySelector(`[data-row-key="${key}"] [data-row-handle]`);
    if (handle === next) return;
    setMenu((now) => (now?.key === key ? null : now));
  };
  useEffect(() => {
    if (!menu) return;
    const onDown = (event: globalThis.PointerEvent) => {
      const row = list.current?.querySelector(`[data-row-key="${menu.key}"]`);
      const target = event.target as Node | null;
      const inside =
        target !== null &&
        (row?.querySelector('[role="menu"]')?.contains(target) ||
          row?.querySelector("[data-row-handle]")?.contains(target));
      if (!inside) setMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menu]);

  return (
    <>
      <div ref={list} className="relative flex flex-col gap-4">
        {rows.map((row, i) => {
          const legend = legendOf(row.key);
          const name = `${move.replace("{n}", String(i + 1))}`;
          const menuId = `${legend}-menu`;
          const lifted = dragging?.key === row.key;
          const items = menuItems(i, rows.length);
          return (
            <fieldset
              key={row.key}
              data-row-key={row.key}
              className={`relative flex flex-wrap items-stretch gap-2${
                separated
                  ? " border-t-2 border-border pt-4 first-of-type:border-t-0 first-of-type:pt-0"
                  : ""
              }${
                !enhanced && spare[i] ? " scripting:hidden" : ""
              }${lifted ? " z-20 -mx-2 rounded-card border-t-transparent bg-surface-raised px-2 shadow-float" : ""}`}
            >
              <legend id={legend} className="sr-only">
                {`${item} ${i + 1}`}
              </legend>
              {!enhanced && (
                <div data-row-number="" className="w-14 shrink-0 self-start scripting:hidden">
                  <TextField
                    label={messages.recipeFormOrder}
                    row={{ legend }}
                    name={`${kind}-order-${i}`}
                    type="text"
                    readOnly={readOnly}
                    inputMode="numeric"
                    defaultValue={initial[i]?.order ?? ""}
                  />
                </div>
              )}
              <button
                type="button"
                data-row-handle=""
                aria-label={name}
                aria-haspopup="menu"
                aria-expanded={menu?.key === row.key}
                aria-controls={menu?.key === row.key ? menuId : undefined}
                onClick={() => openMenu(row.key, i)}
                onPointerDown={(event) => onPointerDown(event, row.key)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                className="flex w-12 shrink-0 cursor-grab touch-none select-none items-center justify-center self-stretch rounded-row text-text-muted transition-colors hover:text-text active:cursor-grabbing no-scripting:hidden"
              >
                <Dots />
              </button>
              {fields(i, row.values, legend, lifted)}
              {menu?.key === row.key && (
                <div
                  id={menuId}
                  role="menu"
                  aria-label={name}
                  onBlur={(event) => onMenuBlur(event, row.key)}
                  className="flex basis-full justify-center gap-2"
                >
                  {items.map((choice) => (
                    <Button
                      key={choice}
                      kind={choice === "remove" ? "danger-text" : "text"}
                      type="button"
                      role="menuitem"
                      tabIndex={menu.item === choice ? 0 : -1}
                      ref={(button) => {
                        menuRefs.current[choice] = button;
                      }}
                      onKeyDown={(event) => onMenuKey(event, i)}
                      onClick={() => choose(i, choice)}
                    >
                      {choice === "up"
                        ? messages.recipeFormMoveUp
                        : choice === "down"
                          ? messages.recipeFormMoveDown
                          : messages.recipeFormRemoveRow}
                    </Button>
                  ))}
                </div>
              )}
            </fieldset>
          );
        })}
      </div>
      <div className="flex justify-center no-scripting:hidden">
        <Button
          kind="text"
          type="button"
          ref={addButton}
          onClick={() => {
            if (!enhanced) return;
            added.current += 1;
            const key = `${kind}-new-${added.current}`;
            const next = addRow(rows, { key, values: { ...empty } });
            setRows(next.rows);
            pending.current = { to: "field", key };
          }}
        >
          {add}
        </Button>
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {dragging && <RemoveZone ref={zone} over={dragging.over} messages={messages} />}
    </>
  );
}

// The six dots of a row's handle.
function Dots() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 20" className="h-5 w-3 fill-current">
      <circle cx="3" cy="3" r="1.75" />
      <circle cx="9" cy="3" r="1.75" />
      <circle cx="3" cy="10" r="1.75" />
      <circle cx="9" cy="10" r="1.75" />
      <circle cx="3" cy="17" r="1.75" />
      <circle cx="9" cy="17" r="1.75" />
    </svg>
  );
}

// While a row is dragged: a round × at the bottom centre, with "Suelta aquí
// para quitarlo" above it, filled with the danger colour while the row is
// over it. A pointer's target only: the menu's "Quitar" does the same for a
// keyboard or a screen reader, so it is hidden from them.
function RemoveZone({
  ref,
  over,
  messages,
}: {
  ref: Ref<HTMLDivElement>;
  over: boolean;
  messages: Messages;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex animate-rise justify-center"
    >
      <div ref={ref} className="flex flex-col items-center gap-2 px-4">
        <p className="rounded-control bg-surface-raised px-3 py-1 text-small font-bold text-text">
          {messages.recipeFormDropToRemove}
        </p>
        <span
          className={`flex size-14 items-center justify-center rounded-full border-2 border-danger text-2xl font-bold transition-colors duration-base ${
            over ? "bg-danger-button text-on-danger-button" : "bg-surface-raised text-danger"
          }`}
        >
          ×
        </span>
      </div>
    </div>
  );
}
