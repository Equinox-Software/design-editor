// Long lists: what fits on the screen at once, the rest while the browser has nothing else to do.

/** Rows of each list that are there before the first paint. */
const FIRST_ROWS = 60;
const ROWS_PER_TURN = 200;
/** Milliseconds of an idle period left to the browser. */
const RESERVE_MS = 4;

const filling = new WeakMap<HTMLElement, object>();

function whenIdle(run: (deadline?: IdleDeadline) => void): void {
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 500 });
  else setTimeout(run, 16);
}

/**
 * Runs lists that yield after every row they add. Filling a container again ends what is left of the filling before.
 * A container that is scrolled gets everything at once, so it keeps its place.
 */
export function fillGradually(container: HTMLElement, lists: Array<Iterator<unknown>>): void {
  const turn = {};
  filling.set(container, turn);
  const add = (list: Iterator<unknown>, rows: number): boolean => {
    for (let row = 0; row < rows; row += 1) if (list.next().done) return false;
    return true;
  };
  const first = container.scrollTop > 0 ? Number.POSITIVE_INFINITY : FIRST_ROWS;
  let open = lists.filter((list) => add(list, first));
  const goOn = (deadline?: IdleDeadline): void => {
    if (filling.get(container) !== turn) return;
    do open = open.filter((list) => add(list, ROWS_PER_TURN));
    while (open.length > 0 && (deadline?.timeRemaining() ?? 0) > RESERVE_MS);
    if (open.length > 0) whenIdle(goOn);
  };
  if (open.length > 0) whenIdle(goOn);
}
