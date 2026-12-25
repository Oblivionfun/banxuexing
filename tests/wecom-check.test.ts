import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it("企微预检只读取指定配置，拒绝权限过宽的文件，不打印配置值", () => {
  const dir = mkdtempSync(join(tmpdir(), "bxx-check-"));
  try {
    const config = join(dir, "settings");
    const key = join(dir, "example-key");
    const sdk = join(dir, "example-sdk");
    writeFileSync(key, "example-key", { mode: 0o600 });
    writeFileSync(sdk, "example-sdk");
    const sample = [
      "SITE_URL=https://example.invalid", "WECOM_CORP_ID=example-corp",
      "WECOM_ARCHIVE_SECRET=example-secret", "WECOM_PUBLIC_KEY_VERSION=1",
      "WECOM_ROOM_ID=example-room", "WECOM_SENDER_ID=example-member",
      `WECOM_PRIVATE_KEY_PATH="${key}"`, `WECOM_SDK_PATH="${sdk}"`,
    ].join("\n");
    const run = () => {
      const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/check-wecom.ts", config], {
        encoding: "utf8", env: { NODE_ENV: "test", PATH: process.env.PATH, WECOM_APP_SECRET: "example-secret" },
      });
      expect(result.stdout + result.stderr).not.toContain("example-");
      return result.status;
    };
    writeFileSync(config, sample, { mode: 0o600 });
    expect(run()).toBe(0);
    chmodSync(key, 0o644);
    expect(run()).toBe(1);
    chmodSync(key, 0o600);
    writeFileSync(config, sample + "\nWECOM_APP_SECRET=example-secret");
    expect(run()).toBe(1);
    writeFileSync(config, sample.replace("https:", "http:"));
    expect(run()).toBe(1);
    chmodSync(config, 0o644);
    expect(run()).toBe(2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
