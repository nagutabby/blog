export type Debounced<Args extends unknown[]> = ((...args: Args) => void) & { cancel: () => void };

/** 最後の呼び出しから waitMs ミリ秒、呼び出しが無かったときだけ fn を実行する */
export function debounce<Args extends unknown[]>(fn: (...args: Args) => void, waitMs: number): Debounced<Args> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const debounced = (...args: Args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}
