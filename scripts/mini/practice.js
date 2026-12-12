import { equation, equations, motion, labOptions } from "../../lib/lab";

Page({
  data: { physics: false, q: 0, v: 2, a: 3, t: 4, guess: "", hint: false, result: "" },
  onLoad(query) { this.refresh(labOptions(query)); },
  refresh(change) {
    const next = { ...this.data, ...change };
    const { q, v, a, t } = next;
    const { question, operation, intermediate, solution } = equation(equations[q]);
    this.setData({
      ...next, question, operation, intermediate, solution, guess: "", hint: false, result: "",
      distance: motion(v, a, t).distance, reduced: motion(v, a / 2, t).distance,
    });
  },
  slide(event) { this.refresh({ [event.currentTarget.dataset.key]: Number(event.detail.value) }); },
  next() { this.refresh({ q: (this.data.q + 1) % equations.length }); },
  mode() { this.refresh({ physics: !this.data.physics }); },
  showHint() { this.setData({ hint: true }); },
  input(event) { this.setData({ guess: event.detail.value, result: "" }); },
  check() {
    const { physics, distance, solution, guess } = this.data;
    const answer = physics ? distance : solution;
    const raw = guess.trim().replace("−", "-");
    this.setData({ result: !raw ? "请先填入答案" : Number(raw) === answer ? "答对了！" : "再想想，或者点开提示" });
  },
  onShareAppMessage() {
    const { physics, q, v, a, t } = this.data;
    return { title: physics ? "加速度减半，位移也减半吗？" : "试一试这道方程",
      path: "/pages/practice/practice?" + (physics ? `lab=motion&v=${v}&a=${a}&t=${t}` : `lab=math&q=${q}`) };
  },
});
