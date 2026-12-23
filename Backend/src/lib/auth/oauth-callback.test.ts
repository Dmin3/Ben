import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { GET } from "@/app/api/auth/oauth/[provider]/callback/route";
import { AppError } from "@/lib/http";
import { completeOAuth } from "./service";

vi.mock("./service", () => ({ completeOAuth: vi.fn() }));
vi.mock("./oauth", () => ({
  consumeOAuthState: async () => ({ action: "LOGIN" }),
  exchangeOAuthCode: async () => ({}),
}));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ FRONTEND_URL: "https://example.com" }) }));

it.each(["google", "naver", "kakao"])("maps %s duplicate email to the supported login error", async provider => {
  vi.mocked(completeOAuth).mockRejectedValueOnce(new AppError(409, "OAUTH_EMAIL_ALREADY_REGISTERED", "duplicate"));
  const request = new NextRequest("https://example.com/callback?code=test&state=test");
  const response = await GET(request, { params: Promise.resolve({ provider }) });
  expect(response.headers.get("location")).toBe("https://example.com/auth/callback?success=0&error=EMAIL_EXISTS");
  expect(response.headers.has("set-cookie")).toBe(false);
});
