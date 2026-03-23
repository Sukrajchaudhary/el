"use client";

import { useEffect, useState } from "react";
import { getCurrentUser } from "aws-amplify/auth";
import { SocialProfile } from "@/lib/dynamodb";
import { getUserProfile } from "@/lib/api-client";
import Dashboard from "@/components/dashboard";
import LoginForm from "@/components/login-form";
import { configureAmplify } from "@/lib/amplify";

const amplifySetup = configureAmplify();

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<SocialProfile | null>(null);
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
        const user = await getCurrentUser();
        if (cancelled) return;

        const userEmail = user.signInDetails?.loginId ?? user.username ?? "";
        setEmail(userEmail);
        setIsAuthenticated(true);

        // Load user profile
        try {
          const userProfile = await getUserProfile();
          if (!cancelled) {
            setProfile(userProfile);
          }
        } catch (error) {
          console.error("Failed to load profile:", error);
        }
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
    return <LoginForm onLoginSuccess={(userEmail) => {
      setEmail(userEmail);
      setIsAuthenticated(true);
    }} />;
  }

  return (
    <main>
      <Dashboard 
        email={email || ""} 
        profile={profile}
        onProfileUpdate={setProfile}
      />
    </main>
  );
}
