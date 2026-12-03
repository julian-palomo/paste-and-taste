// What a click on the red button does once JavaScript runs, with the
// browser's event and dialog passed in, so tests run it on Node.

type Click = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
};

// Opens the sheet instead of following the link. A dialog with no showModal,
// or none at all, leaves the link to open the question's own page; so does a
// click meant for a new tab or window.
export function openSheet(event: Click, dialog: { showModal?: () => void } | null): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  if (typeof dialog?.showModal !== "function") return;
  event.preventDefault();
  dialog.showModal();
}
