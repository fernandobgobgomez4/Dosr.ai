// "A lesson is open" (D2, 1.1.2). A moment card in a logger opens its lesson as the log saves, so the
// automatic Pro sheets that come due right after a log (the first-dose sheet, the first-log onboarding
// sheet) would land on the lesson they're reading. They wait here until no lesson is open, then open a
// beat after it has gone. Module-level, like lib/sheetComing: the screens that arm a sheet can unmount
// before it opens. While one waits, sheetComing holds, so the tour doesn't start under it.
import { setSheetComing } from './sheetComing';

// The lesson's close (a back push) has finished before the sheet rises.
const AFTER_LESSON_MS = 600;

let open = 0;
const waiting: (() => void)[] = [];

function sync() {
  setSheetComing('after-lesson', waiting.length > 0);
}

function flush() {
  setTimeout(() => {
    if (open > 0) return; // the next lesson opened inside the beat: keep waiting for that one
    const run = waiting.splice(0);
    sync();
    run.forEach((f) => f());
  }, AFTER_LESSON_MS);
}

/** Call from the lesson screen's mount effect; returns the cleanup to run on unmount. */
export function lessonOpened(): () => void {
  open += 1;
  return () => {
    open = Math.max(0, open - 1);
    if (open === 0 && waiting.length) flush();
  };
}

/** Run `f` now, or once no lesson is open. */
export function afterLesson(f: () => void) {
  if (open === 0) return f();
  waiting.push(f);
  sync();
}
