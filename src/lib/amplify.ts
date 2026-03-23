"use client";

import { Amplify } from "aws-amplify";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { CookieStorage } from "aws-amplify/utils";

let configured = false;

type ConfigureResult =
  | { ok: true }
  | { ok: false; error: string };

const must = (value: string | undefined, key: string): string => {
  const out = value?.trim();
  if (!out) throw new Error(`Missing env: ${key}`);
  return out;
};

export function configureAmplify() {
  if (configured) return { ok: true } satisfies ConfigureResult;

  try {
    const userPoolId = must(process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID, "NEXT_PUBLIC_COGNITO_USER_POOL_ID");
    const userPoolClientId = must(
      process.env.NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID,
      "NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID"
    );

    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId,
          userPoolClientId,
        },
      },
    });

    const cookieDomain = process.env.NEXT_PUBLIC_AUTH_COOKIE_DOMAIN?.trim();
    cognitoUserPoolsTokenProvider.setKeyValueStorage(
      new CookieStorage({
        domain: cookieDomain || undefined,
        path: "/",
        secure: window.location.protocol === "https:",
        sameSite: "lax",
        expires: 7,
      })
    );

    configured = true;
    return { ok: true } satisfies ConfigureResult;
  } catch (error) {
    return {
      ok: false,
      error: (error as Error)?.message ?? "Amplify configuration failed.",
    } satisfies ConfigureResult;
  }
}
