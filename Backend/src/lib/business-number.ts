import { createHmac } from "node:crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/http";

export function normalizeBusinessNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!/^\d{10}$/.test(digits)) {
    throw new AppError(400, "INVALID_BUSINESS_NUMBER", "사업자등록번호 형식이 올바르지 않습니다.");
  }
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  const numbers = [...digits].map(Number);
  const sum = weights.reduce((total, weight, index) => total + weight * numbers[index], 0)
    + Math.floor((numbers[8] * 5) / 10);
  if ((10 - (sum % 10)) % 10 !== numbers[9]) {
    throw new AppError(400, "INVALID_BUSINESS_NUMBER", "유효하지 않은 사업자등록번호입니다.");
  }
  return digits;
}

export function businessNumberHash(value: string) {
  return createHmac("sha256", getEnv().JWT_REFRESH_SECRET)
    .update(normalizeBusinessNumber(value))
    .digest("hex");
}

export function displayBusinessNumber(number: string | null, last4: string | null) {
  if (number) return number.slice(0, 3) + "-" + number.slice(3, 5) + "-" + number.slice(5);
  return last4 ? "***-**-*" + last4 : null;
}
