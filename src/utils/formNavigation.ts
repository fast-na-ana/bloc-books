/**
 * Keyboard-only data entry.
 *
 * Accountants fill entries without leaving the home row, so Enter has to
 * behave like Tab inside a form. The DOM order of the controls already
 * matches the visual top-to-bottom, left-to-right order (form sections are
 * rendered into a `grid-cols-2` which fills row by row), so "next field" is
 * simply the next focusable control in the document.
 */

const focusableSelector = [
  'input:not([type="hidden"])',
  'textarea',
  'select',
  '[tabindex]',
].join(',');

/**
 * Inputs that accept a text selection. Calling `select()` on the others
 * (`date`, `checkbox`, ...) throws in some engines.
 */
const selectableInputTypes = new Set([
  'text',
  'search',
  'url',
  'tel',
  'password',
  'number',
]);

export const formRootAttribute = 'data-form-root';

export const pageContentId = 'page-content';

/**
 * Hand keyboard focus to the page beside the sidebar, so navigating with the
 * keyboard continues into the page instead of dropping focus onto the body.
 * Tab then carries on into the page's own controls.
 */
export function focusPageContent(): boolean {
  const content = document.getElementById(pageContentId);
  if (!content) {
    return false;
  }

  content.focus();
  return document.activeElement === content;
}

function isFocusable(el: HTMLElement): boolean {
  if (el.tabIndex < 0) {
    return false;
  }

  if (el.hasAttribute('disabled')) {
    return false;
  }

  if (el instanceof HTMLInputElement && el.readOnly) {
    return false;
  }

  if (el instanceof HTMLTextAreaElement && el.readOnly) {
    return false;
  }

  /**
   * `offsetParent` is null for anything `display: none`, which is how the
   * Date and Currency controls hide their input until it is activated.
   */
  return !!el.offsetParent;
}

function getFormRoot(el: HTMLElement): HTMLElement | null {
  return el.closest(`[${formRootAttribute}]`);
}

function getFocusableControls(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(focusableSelector)
  ).filter(isFocusable);
}

/**
 * Move focus to the control after `current` within the same form.
 *
 * @param current the control focus is moving away from
 * @param root form container to search within, defaults to the nearest
 *  element marked with `formRootAttribute`
 * @returns whether focus was moved
 */
export function focusNextControl(
  current: HTMLElement,
  root?: HTMLElement | null
): boolean {
  const container = root ?? getFormRoot(current);
  if (!container) {
    return false;
  }

  const controls = getFocusableControls(container);
  const next = controls[controls.indexOf(current) + 1];
  if (!next) {
    return false;
  }

  next.focus();
  selectContents(next);
  return true;
}

/**
 * Same as `focusNextControl`, but for the case where the value that was just
 * committed re-renders the form.
 *
 * Setting a value on a doc runs its formulas, which is asynchronous and ends
 * in the section being rebuilt. Focusing straight away lands on a control
 * that is about to be replaced, and focus drops to the body. So this retries
 * over a few frames until the focus sticks, re-resolving the target each time
 * because the element identities change underneath it.
 */
export async function focusNextControlAfterUpdate(
  current: HTMLElement,
  formRoot?: HTMLElement | null
): Promise<boolean> {
  const root = formRoot ?? getFormRoot(current);
  if (!root) {
    return false;
  }

  const startIndex = getFocusableControls(root).indexOf(current);
  if (startIndex === -1) {
    return false;
  }

  for (const delay of [0, 60, 180, 400]) {
    await wait(delay);

    const activeEl = document.activeElement;

    /**
     * Something outside the form now owns the keyboard, most likely a
     * confirmation dialog that the user opened in the meantime. Never pull
     * focus back out of it.
     */
    if (activeEl && activeEl !== document.body && !root.contains(activeEl)) {
      return false;
    }

    /**
     * Focus already moved off the starting control and is resting on some
     * other control in this form. Good enough: retrying from here would only
     * fight whatever put it there.
     */
    if (activeEl && activeEl !== current && root.contains(activeEl)) {
      return true;
    }

    const controls = getFocusableControls(root);
    const index = current.isConnected ? controls.indexOf(current) : startIndex;
    const next = controls[index + 1];
    if (!next) {
      continue;
    }

    next.focus();
    selectContents(next);

    /**
     * Only settled once the focus survives the following frame; a re-render
     * landing right after would otherwise undo it silently.
     */
    await wait(80);
    if (document.activeElement === next) {
      return true;
    }
  }

  return false;
}

/**
 * Put the keyboard back into the form once a save has settled.
 *
 * A successful save re-renders the form and can replace the route, which
 * leaves focus stranded on the body. Only acts when focus is actually adrift,
 * so it never yanks the keyboard away from wherever the user has moved on to.
 */
export async function restoreFocusToForm(
  root: HTMLElement | null | undefined
): Promise<boolean> {
  if (!root) {
    return false;
  }

  /**
   * Checked over a few passes: the confirmation dialog still holds focus as
   * it closes, and the save's re-render only strands it a moment later.
   */
  for (const delay of [0, 150, 400]) {
    await wait(delay);

    const active = document.activeElement;
    if (active && active !== document.body) {
      continue;
    }

    const first = getFocusableControls(root)[0];
    if (first) {
      first.focus();
      return true;
    }

    if (focusPageContent()) {
      return true;
    }
  }

  return false;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function selectContents(el: HTMLElement): void {
  if (!(el instanceof HTMLInputElement)) {
    return;
  }

  if (!selectableInputTypes.has(el.type)) {
    return;
  }

  try {
    el.select();
  } catch {
    // Engine refused the selection, focus alone is enough.
  }
}

/**
 * Enter advances to the next field, but only once the focused control has
 * had its own go at the key. Controls that consume Enter for something else
 * (AutoComplete confirming a suggestion, Table adding a row) call
 * `preventDefault` or are not inputs at all, and are left alone here.
 *
 * Meant to be used as a `keydown` listener on the form container, so it runs
 * after the control's own listeners have bubbled.
 */
export function handleEnterAdvance(
  e: KeyboardEvent,
  root?: HTMLElement | null
): void {
  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }

  if (e.defaultPrevented) {
    return;
  }

  const target = e.target;

  /**
   * A textarea keeps Enter for newlines, and non-input targets (the Table
   * control's "Add Row", buttons) keep their native Enter behaviour.
   */
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  e.preventDefault();

  /**
   * Leaving the field commits its value on blur, which can re-render the
   * section (a changed quantity re-runs the totals), so use the settling
   * variant. It focuses on its first pass, so there is no perceptible delay.
   */
  void focusNextControlAfterUpdate(target, root);
}

/**
 * Shift+Enter is a second way to save, reachable without moving off the
 * field being edited.
 *
 * This cannot go through the `Shortcuts` class: `useKeys` deliberately drops
 * keys pressed inside an input unless Alt/Ctrl/Meta is held, and Shift alone
 * does not qualify. So it is handled at the form container instead, in the
 * capture phase — see `handleEnterAdvanceInCapture` for why.
 */
export function isSaveChord(e: KeyboardEvent): boolean {
  return (
    e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey
  );
}

/**
 * Chromium's date and time inputs consume keys for their own segment editing
 * and never let them bubble, so a listener on the form container never sees
 * an Enter pressed inside one.
 */
const keySwallowingInputTypes = new Set([
  'date',
  'datetime-local',
  'month',
  'time',
  'week',
]);

/**
 * The capture-phase half of "Enter moves to the next field", for the controls
 * above. Capture runs before the control gets the key at all, which is the
 * only place these are reachable.
 *
 * Only these types are handled here. Everything else stays on the bubble
 * path, where `defaultPrevented` can be trusted to say whether the control
 * has already claimed Enter for itself.
 */
export function handleEnterAdvanceInCapture(
  e: KeyboardEvent,
  root?: HTMLElement | null
): void {
  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }

  const target = e.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  if (!keySwallowingInputTypes.has(target.type)) {
    return;
  }

  e.preventDefault();
  void focusNextControlAfterUpdate(target, root);
}
