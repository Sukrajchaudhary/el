"use client";

import { useEffect, useState } from "react";
import { getCurrentUser } from "aws-amplify/auth";
import Dashboard from "@/components/dashboard/index";
import LoginForm from "@/components/login-form";
import { CustomAdminShell } from "@/components/custom-admin-shell";
import { configureAmplify } from "@/lib/amplify";

const amplifySetup = configureAmplify();
const SESSION_BOOTSTRAP_TIMEOUT_MS = 10000;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    if (!amplifySetup.ok) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const loadSession = async () => {
      setLoading(true);
      try {
        const user = await withTimeout(
          getCurrentUser(),
          SESSION_BOOTSTRAP_TIMEOUT_MS,
          `Session bootstrap timeout after ${SESSION_BOOTSTRAP_TIMEOUT_MS}ms`
        );
        if (cancelled) return;

        const userEmail = user.signInDetails?.loginId ?? user.username ?? "";
        setEmail(userEmail);
        setIsAuthenticated(true);
      } catch {
        if (cancelled) return;
        setEmail(null);
        setIsAuthenticated(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-600">Loading...</div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginForm
        onLoginSuccess={(userEmail) => {
          setEmail(userEmail);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  return (
    <main>
      <CustomAdminShell email={email || ""}>
        <Dashboard />
      </CustomAdminShell>
    </main>
  );
}
