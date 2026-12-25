import { expect, it, vi } from "vitest";
import { probeWecom } from "../scripts/wecom-probe";

const env = {
  WECOM_CORP_ID: "example-corp", WECOM_CHAT_ID: "example-room", WECOM_SENDER_ID: "example-teacher",
  WECOM_APP_SECRET: "example-app", WECOM_ARCHIVE_SECRET: "example-archive", WECOM_ROOM_ID: "example-room",
};
const teacher = { type: 1, userid: env.WECOM_SENDER_ID };
const parent = { type: 2, userid: "example-parent" };
const agree = { exteranalopenid: parent.userid, agree_status: "Agree", status_change_time: 1735690000 };

function simulate(members = [teacher, parent], ids = [teacher.userid], agreeinfo = [agree]) {
  const responses = [
    { access_token: "example-contact-token" },
    { group_chat: { chat_id: env.WECOM_CHAT_ID, member_list: members } },
    { access_token: "example-archive-token" }, { ids }, { agreeinfo },
  ];
  return vi.fn<typeof fetch>(async () => Response.json({ errcode: 0, ...responses.shift() }));
}

it("客户群核验只查询指定群，不请求姓名或存档权限", async () => {
  const request = simulate();
  const result = await probeWecom("group", { ...env, WECOM_ARCHIVE_SECRET: undefined, WECOM_ROOM_ID: undefined }, request);
  expect(result.ok).toBe(true);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][1]?.body).toBe(JSON.stringify({ chat_id: env.WECOM_CHAT_ID, need_name: 0 }));
  expect(result.message).not.toContain("example-");
});

it("两种令牌分开使用，只访问企微官方的只读接口，拒绝重定向", async () => {
  const request = simulate();
  const result = await probeWecom("archive", env, request);
  expect(result.ok).toBe(true);
  const urls = request.mock.calls.map(([url, init]) => {
    expect(init?.redirect).toBe("error");
    const value = new URL(String(url));
    expect(value.origin).toBe("https://qyapi.weixin.qq.com");
    return value;
  });
  expect(urls.map(url => url.pathname)).toEqual([
    "/cgi-bin/gettoken", "/cgi-bin/externalcontact/groupchat/get", "/cgi-bin/gettoken",
    "/cgi-bin/msgaudit/get_permit_user_list", "/cgi-bin/msgaudit/check_room_agree",
  ]);
  expect(urls[0].searchParams.get("corpsecret")).toBe(env.WECOM_APP_SECRET);
  expect(urls[1].searchParams.get("access_token")).toBe("example-contact-token");
  expect(urls[2].searchParams.get("corpsecret")).toBe(env.WECOM_ARCHIVE_SECRET);
  for (const url of urls.slice(3)) expect(url.searchParams.get("access_token")).toBe("example-archive-token");
  expect(request.mock.calls[4][1]?.body).toBe(JSON.stringify({ roomid: env.WECOM_ROOM_ID }));
  expect(result.message).not.toContain("example-");
});

it("缺少凭据、复用凭据或群不一致时不发网络请求", async () => {
  const request = simulate();
  for (const patch of [{ WECOM_ARCHIVE_SECRET: "" }, { WECOM_APP_SECRET: env.WECOM_ARCHIVE_SECRET },
    { WECOM_ROOM_ID: "other" }, { WECOM_CHAT_ID: "*" }]) {
    expect((await probeWecom("archive", { ...env, ...patch }, request)).ok).toBe(false);
  }
  expect(request).not.toHaveBeenCalled();
});

it("未找到群内老师、存档未生效、同意记录缺失或拒绝均不能通过", async () => {
  for (const request of [
    simulate([parent]), simulate([teacher]), simulate(undefined, []),
    simulate(undefined, undefined, []), simulate(undefined, undefined, [agree, agree]),
    simulate(undefined, undefined, [{ ...agree, agree_status: "Disagree" }]),
    simulate(undefined, undefined, [{ ...agree, exteranalopenid: "example-other" }]),
    simulate([teacher, parent, { ...parent, userid: "example-new" }]),
  ]) {
    const result = await probeWecom("archive", env, request);
    expect(result.ok).toBe(false);
    expect(result.message).not.toContain("example-");
  }
});

it("只报告错误码，不回显上游错误信息或带令牌的 URL", async () => {
  const api = await probeWecom("group", env, async () => Response.json({ errcode: 60020, errmsg: "example-private" }));
  expect(api.ok).toBe(false);
  expect(api.message).toContain("60020");
  expect(api.message).not.toContain("example-");
  const net = await probeWecom("group", env, async url => { throw new Error(String(url)); });
  expect(net.ok).toBe(false);
  expect(net.message).not.toContain("example-");
});

it("同意生效时间和群成员共同限定自动采集授权，群成员排序不影响快照", async () => {
  const original = await probeWecom("archive", env, simulate());
  expect(original.since).toBe(1735690000000);
  expect(original.fingerprint).toMatch(/^[a-f0-9]{64}$/);
  const reordered = await probeWecom("archive", env, simulate([parent, teacher]));
  expect(reordered.fingerprint).toBe(original.fingerprint);
  const updated = await probeWecom("archive", env, simulate(undefined, undefined,
    [{ ...agree, status_change_time: agree.status_change_time + 1 }]));
  expect(updated.fingerprint).not.toBe(original.fingerprint);
  const joined = await probeWecom("archive", env, simulate([teacher, parent, { type: 1, userid: "new" }]));
  expect(joined.fingerprint).not.toBe(original.fingerprint);
});
