/**
 * File de priorité binaire (tas minimum) maison.
 * Priorité : `f` croissant, puis `tie` croissant à égalité.
 */
export class MinHeap {
  private readonly f: number[] = [];
  private readonly tie: number[] = [];
  private readonly values: number[] = [];

  get size(): number {
    return this.values.length;
  }

  push(value: number, f: number, tie = 0): void {
    this.f.push(f);
    this.tie.push(tie);
    this.values.push(value);
    this.up(this.values.length - 1);
  }

  /** Retire et renvoie la valeur de plus petite priorité, ou undefined si le tas est vide. */
  pop(): number | undefined {
    const n = this.values.length;
    if (n === 0) return undefined;
    const top = this.values[0];
    this.swap(0, n - 1);
    this.f.pop();
    this.tie.pop();
    this.values.pop();
    if (this.values.length > 0) this.down(0);
    return top;
  }

  private less(i: number, j: number): boolean {
    const fi = this.f[i] ?? Infinity;
    const fj = this.f[j] ?? Infinity;
    if (fi !== fj) return fi < fj;
    return (this.tie[i] ?? 0) < (this.tie[j] ?? 0);
  }

  private swap(i: number, j: number): void {
    const swapIn = (a: number[]): void => {
      const t = a[i] as number;
      a[i] = a[j] as number;
      a[j] = t;
    };
    swapIn(this.f);
    swapIn(this.tie);
    swapIn(this.values);
  }

  private up(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  private down(i: number): void {
    const n = this.values.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let best = i;
      if (l < n && this.less(l, best)) best = l;
      if (r < n && this.less(r, best)) best = r;
      if (best === i) break;
      this.swap(i, best);
      i = best;
    }
  }
}
