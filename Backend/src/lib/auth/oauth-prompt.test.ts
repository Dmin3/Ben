import { expect, it, vi } from "vitest";
import { createOAuthAuthorizationUrl } from "./oauth";

vi.mock("@/lib/redis", () => ({ ensureRedisConnected: async () => ({ set: vi.fn() }) }));
vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    APP_BASE_URL: "https://example.com",
    GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test",
    NAVER_CLIENT_ID: "test", NAVER_CLIENT_SECRET: "test",
    KAKAO_CLIENT_ID: "test", KAKAO_CLIENT_SECRET: "test",
  }),
}));

it("requests provider-specific reauthentication for Kakao and Naver login only", async () => {
  for (const action of ["LOGIN", "MAIN_LOGIN", "SUB_LOGIN", "MAIN_SIGNUP", "LINK", "INVITE"] as const) {
    const url = await createOAuthAuthorizationUrl({ provider: "kakao", action });
    expect(url.searchParams.get("prompt")).toBe(action.endsWith("LOGIN") ? "login" : null);
    expect(url.searchParams.has("auth_type")).toBe(false);
    const naver = await createOAuthAuthorizationUrl({ provider: "naver", action });
    expect(naver.searchParams.get("auth_type")).toBe(action.endsWith("LOGIN") ? "reauthenticate" : null);
  }
  for (const provider of ["google", "naver"] as const) {
    const url = await createOAuthAuthorizationUrl({ provider, action: "LOGIN" });
    expect(url.searchParams.get("prompt")).toBe(provider === "google" ? "select_account" : null);
  }
});
