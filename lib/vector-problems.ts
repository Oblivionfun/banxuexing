import type { ExamQuestion } from "@/lib/exam";
import { add, coord, fraction, norm, normSteps, scale, square, sub, type Focus, type Pair, type Pick } from "./vector-math";

const tex = String.raw;
type Part = [task: string, answer: string, explanation: string];

function problem(topic: string, given: string, a: Part, b: Part, c: Part): ExamQuestion {
  const parts = [a, b, c];
  return {
    topic, kind: "long", options: [], points: 10,
    stem: [given, ...parts.map(([task], i) => `（${i + 1}）${task}（${i === 2 ? 4 : 3} 分）`)].join("\n"),
    answer: parts.map(([, answer], i) => `（${i + 1}）${answer}`).join("　"),
    solution: parts.map(([, , solution], i) => `（${i + 1}）${solution}`).join("\n"),
  };
}

function parameters(r: Pick, hard: boolean) {
  const x = r(2, 4);
  const y = r(1, 4);
  const z = r(1, 4);
  const k = r(2, 3);
  const n = r(2, 5);
  const a: Pair = [x, -y];
  const b: Pair = [x, z];
  const d = sub(scale(a, hard ? 3 : 2), scale(b, hard ? 2 : 1));
  const expr = hard ? tex`3\vec a-2\vec b` : tex`2\vec a-\vec b`;
  const length = norm([k * x, n]);
  const m = hard ? (k + 1) * z + y : -k * y;
  return problem("线性运算、共线与模长",
    tex`已知 $\vec a=${coord(a)}$，$\vec b=${coord(b)}$，$\vec c=(${k * x},m)$。各小问独立作答。`,
    [
      tex`求 $${expr}$。`,
      tex`$${coord(d)}$`,
      tex`横坐标为 $${x}$，纵坐标为 $-${hard ? 3 : 2}\times ${y}-${hard ? 2 * z : z}=${d[1]}$，得 $${coord(d)}$。`,
    ],
    [
      hard ? tex`若 $\vec a+\vec c$ 与 $\vec b$ 共线，求 $m$。` : tex`若 $\vec c$ 与 $\vec a$ 共线，求 $m$。`,
      tex`$m=${m}$`,
      hard ? tex`比较横坐标得 $\vec a+\vec c=${k + 1}\vec b$。因此 $m-${y}=${(k + 1) * z}$，得 $m=${m}$。`
        : tex`比较横坐标得 $\vec c=${k}\vec a$，故 $m=${m}$。`,
    ],
    [
      tex`若 $|\vec c|=${length}$，求 $m$ 的所有可能值。`,
      tex`$m=\pm ${n}$`,
      tex`两边平方得 $${(k * x) ** 2}+m^2=${square([k * x, n])}$，故 $m^2=${n * n}$，两根 $m=\pm ${n}$ 均符合题意。`,
    ],
  );
}

function parallelogram(r: Pick, hard: boolean) {
  const a: Pair = [-r(1, 4), r(1, 4)];
  const b: Pair = [r(1, 3), -r(1, 3)];
  const c: Pair = [b[0] + r(1, 4), r(1, 4)];
  const ab = sub(b, a);
  const bc = sub(c, b);
  const d = add(a, bc);
  const ac = sub(c, a);
  const move = hard ? add(scale(ab, 3), bc) : ac;
  const label = hard ? "PE" : "AP";
  return problem("平行四边形与对角线",
    tex`依次连接 $A${coord(a)}$，$B${coord(b)}$，$C${coord(c)}$，$D$ 得平行四边形 $ABCD$，对角线交于 $P$。`,
    [
      tex`求 $\overrightarrow{AB}$ 和 $\overrightarrow{BC}$。`,
      tex`$${coord(ab)}$，$${coord(bc)}$`,
      tex`按终点坐标减起点坐标，$\overrightarrow{AB}=${coord(ab)}$，$\overrightarrow{BC}=${coord(bc)}$。`,
    ],
    [
      tex`求点 $D$ 的坐标和边 $AD$ 的长。`,
      tex`$D${coord(d)}$，$AD=${norm(bc)}$`,
      tex`由 $\overrightarrow{AD}=\overrightarrow{BC}$，得 $D${coord(d)}$，且 $AD=BC=${normSteps(bc)}$。`,
    ],
    [
      (hard ? tex`若 $\overrightarrow{AE}=2\overrightarrow{AB}+\overrightarrow{AD}$，` : "")
        + tex`求 $\overrightarrow{${label}}$ 及其模。`,
      tex`$${coord(move, 2)}$，$${norm(move, 2)}$`,
      tex`$P$ 是 $AC$ 的中点，$\overrightarrow{AP}=\frac12\overrightarrow{AC}=${coord(ac, 2)}$。`
        + (hard ? tex`故 $\overrightarrow{PE}=\overrightarrow{AE}-\overrightarrow{AP}=${coord(move, 2)}$。` : "")
        + tex`两分量平方求和再开方，得 $|\overrightarrow{${label}}|=${norm(move, 2)}$。`,
    ],
  );
}

function ratio(r: Pick, hard: boolean) {
  const k = hard ? r(2, 4) : 2;
  const n = k + 1;
  const a: Pair = [-r(1, 4), r(1, 4)];
  const ab: Pair = [n * r(1, 3), n * r(1, 3) + (hard ? 1 : 0)];
  const b = add(a, ab);
  const p = add(scale(a, n), scale(ab, k));
  const c: Pair = [p[0] / n + r(1, 3), Math.floor(p[1] / n) - (hard ? 0 : r(1, 3))];
  const pc = sub(scale(c, n), p);
  return problem("中点与定比分点",
    tex`已知 $A${coord(a)}$，$B${coord(b)}$，$C${coord(c)}$，点 $P$ 在线段 $AB$ 上。`,
    [
      tex`求线段 $AB$ 的中点 $M$ 的坐标。`,
      tex`$M${coord(add(a, b), 2)}$`,
      tex`对应坐标分别取平均数，得 $M${coord(add(a, b), 2)}$。`,
    ],
    [
      tex`若 $\overrightarrow{AP}=${k}\overrightarrow{PB}$，求点 $P$ 的坐标。`,
      tex`$P${coord(p, n)}$`,
      tex`由 $\overrightarrow{AP}+\overrightarrow{PB}=\overrightarrow{AB}$，得 $\overrightarrow{AP}=${fraction(k, n)}\overrightarrow{AB}=${coord(scale(ab, k), n)}$。加到 $A$ 的坐标上得 $P${coord(p, n)}$。`,
    ],
    [
      tex`在第（2）问的条件下，求线段 $PC$ 的长。`,
      tex`$PC=${norm(pc, n)}$`,
      tex`$\overrightarrow{PC}=${coord(pc, n)}$，所以 $PC^2=${fraction(square(pc), n * n)}$。取正平方根得 $PC=${norm(pc, n)}$。`,
    ],
  );
}

// P 是直线 OC 与 AB 的交点。p 表示 n 倍的 P 坐标，n = u + v。
function followUp(topic: Focus, a: Pair, b: Pair, p: Pair, u: number, v: number): Part {
  const n = u + v;
  const pa = sub(scale(a, n), p);
  switch (topic) {
    case "线性运算":
      return [
        tex`若 $\overrightarrow{AP}=x\overrightarrow{OA}+y\overrightarrow{OB}$，求 $(x,y)$。`,
        tex`$${coord([-v, v], n)}$`,
        tex`$\overrightarrow{AP}=\overrightarrow{OP}-\overrightarrow{OA}=${fraction(v, n)}(\overrightarrow{OB}-\overrightarrow{OA})$。由基底表示的唯一性得 $(x,y)=${coord([-v, v], n)}$。`,
      ];
    case "向量相等": {
      const d = coord(add(p, scale(sub(b, a), n)), n);
      return [
        tex`若 $\overrightarrow{PD}=\overrightarrow{AB}$，求 $D$ 的坐标。`,
        tex`$D${d}$`,
        tex`$\overrightarrow{PD}=\overrightarrow{AB}=${coord(sub(b, a))}$。将 $P$ 沿该方向平移相应距离，得 $D${d}$。`,
      ];
    }
    case "中点与定比分点": {
      const m = coord(scale(p, n + 1), 2 * n);
      return [
        tex`若 $M$ 是线段 $PC$ 的中点，求 $M$ 的坐标。`,
        tex`$M${m}$`,
        tex`$\overrightarrow{OM}=\frac12(\overrightarrow{OP}+\overrightarrow{OC})=${fraction(n + 1, 2 * n)}\overrightarrow{OC}$，故 $M${m}$。`,
      ];
    }
    case "平行四边形": {
      const d = coord(scale(pa, -1), n);
      return [
        tex`若 $OAPD$ 为平行四边形，求 $D$ 的坐标。`,
        tex`$D${d}$`,
        tex`$OP$ 是对角线，故 $\overrightarrow{OD}=\overrightarrow{AP}=\overrightarrow{OP}-\overrightarrow{OA}=${d}$，得 $D${d}$。`,
      ];
    }
    case "共线":
      return [
        tex`若 $\overrightarrow{PA}=\lambda\overrightarrow{PB}$，求 $\lambda$ 并判断两向量的方向关系。`,
        tex`$\lambda=${fraction(-v, u)}$，反向`,
        tex`$\overrightarrow{PA}=-${fraction(v, n)}\overrightarrow{AB}$，$\overrightarrow{PB}=${fraction(u, n)}\overrightarrow{AB}$，故 $\lambda=${fraction(-v, u)}<0$，两向量反向。`,
      ];
    case "模长":
      return [
        tex`求 $PA$ 的长及比值 $\frac{PA}{AB}$。`,
        tex`$PA=${norm(pa, n)}$，$\frac{PA}{AB}=${fraction(v, n)}$`,
        tex`$\overrightarrow{PA}=${coord(pa, n)}$，故 $PA=${norm(pa, n)}$。又 $\overrightarrow{PA}=-${fraction(v, n)}\overrightarrow{AB}$，故 $\frac{PA}{AB}=${fraction(v, n)}$。`,
      ];
  }
}

function intersection(r: Pick, hard: boolean, focus: Focus) {
  const a: Pair = [r(2, 4), hard ? -r(1, 3) : 0];
  const b: Pair = [hard ? r(1, 3) : 0, r(2, 4)];
  const u = hard ? r(3, 4) : 2;
  const v = hard ? r(1, 2) : 1;
  const n = u + v;
  const c = add(scale(a, u), scale(b, v));
  return problem("基底、交点与" + focus,
    tex`$O$ 是坐标原点，已知 $A${coord(a)}$，$B${coord(b)}$，$\overrightarrow{OC}=${u}\overrightarrow{OA}+${v === 1 ? "" : v}\overrightarrow{OB}$。直线 $OC$ 与 $AB$ 交于 $P$。`,
    [
      tex`求点 $C$ 的坐标及 $OC$ 的长。`,
      tex`$C${coord(c)}$，$OC=${norm(c)}$`,
      tex`按坐标数乘、相加，得 $\overrightarrow{OC}=${coord(c)}$，所以 $OC=${normSteps(c)}$。`,
    ],
    [
      tex`设 $\overrightarrow{OP}=t\overrightarrow{OC}$，求 $t$ 及点 $P$ 的坐标。`,
      tex`$t=${fraction(1, n)}$，$P${coord(c, n)}$`,
      tex`设 $\overrightarrow{AP}=s\overrightarrow{AB}$，则 $\overrightarrow{OP}=(1-s)\overrightarrow{OA}+s\overrightarrow{OB}$。比较系数并相加得 $${n}t=1$，故 $t=${fraction(1, n)}$，$P${coord(c, n)}$。`,
    ],
    followUp(focus, a, b, c, u, v),
  );
}

export function vectorProblems(r: Pick, hard: boolean, focus: Focus) {
  return [parameters(r, hard), parallelogram(r, hard), ratio(r, hard), intersection(r, hard, focus)];
}
