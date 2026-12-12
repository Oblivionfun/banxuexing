import type { Metadata } from "next";
import { AccessPage } from "@/components/site/access-page";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "管理入口" };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;

  return (
    <AccessPage>
      <h1 className="text-2xl font-semibold text-ink">教务工作台</h1>
      <p className="mt-3 text-ink-2">使用管理口令进入教务工作台。</p>
      <LoginForm next={typeof next === "string" ? next : "/admin"} />
    </AccessPage>
  );
}
