"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "aws-amplify/auth";
import Dashboard from "@/components/dashboard/index";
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

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (!amplifySetup.ok) {
      router.replace("/");
      return;
    }

    let cancelled = false;

    const loadSession = async () => {
      try {
        const user = await withTimeout(
          getCurrentUser(),
          SESSION_BOOTSTRAP_TIMEOUT_MS,
          `Session bootstrap timeout after ${SESSION_BOOTSTRAP_TIMEOUT_MS}ms`
        );

        if (cancelled) return;
        setEmail(user.signInDetails?.loginId ?? user.username ?? "");
      } catch {
        if (!cancelled) {
          router.replace("/");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-600">Loading admin dashboard...</p>
      </main>
    );
  }

  return (
    <CustomAdminShell email={email}>
      <Dashboard />
    </CustomAdminShell>
  );
}
