import type { Metadata } from "next";
import { AccessPage } from "@/components/site/access-page";

export const metadata: Metadata = { title: "请使用专属链接打开" };

export default async function DeniedPage({ searchParams }: PageProps<"/denied">) {
  const { reason } = await searchParams;
  const expired = reason === "expired";

  return (
    <AccessPage>
      <h1 className="text-2xl font-semibold text-ink">
          {expired ? "这个链接已经失效" : "请用工作人员发给您的链接打开"}
      </h1>
      <p className="mt-4 text-ink-2">
        {expired
          ? "链接可能已经更换。请在微信群里向工作人员要一个新的链接，点开后就能继续查看。"
          : "请在当前浏览器中打开工作人员发送的原专属链接，再回到学习档案查看。微信和手机浏览器可能需要分别打开一次。"}
      </p>
      <p className="mt-8 border-t border-rule pt-5 text-sm text-ink-3">
        工作人员请前往{" "}
        <a href="/admin/login" className="text-brand underline">
          管理入口
        </a>
        。
      </p>
    </AccessPage>
  );
}
