import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { VectorDemo } from "./vector-demo";

export const metadata = { title: "平面向量 · 互动课堂与专项卷示例" };
export const dynamic = "force-dynamic";
export default function Page() {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="bg-brand text-white">
        <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between px-4 sm:px-7">
          <Link className="inline-flex min-h-11 items-center gap-2" href="/welcome#tools">
            <ArrowLeft className="size-4" />
            伴学星
          </Link>
          <span className="text-sm">数学　/　高中 · 示例课堂</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-7 pb-16 sm:px-7 sm:pt-10">
        <h1 className="text-2xl font-semibold sm:text-3xl">从两个点，读懂一个向量</h1>
        <p className="mt-3 mb-6 max-w-2xl text-ink-2">
          拖动坐标，观察位移与长度怎样改变。再用两节示例课的学习重点，组合一份专属练习。
        </p>
        <VectorDemo />
      </main>
    </div>
  );
}
