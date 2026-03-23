"use client";

import { useState } from "react";
import { signOut } from "aws-amplify/auth";
import { SocialProfile } from "@/lib/dynamodb";
import PostsTab from "./dashboard/posts-tab";
import CommentsTab from "./dashboard/comments-tab";
import ProfileTab from "./dashboard/profile-tab";

interface DashboardProps {
  email: string;
  profile: SocialProfile | null;
  onProfileUpdate: (profile: SocialProfile) => void;
}

type TabType = "posts" | "comments" | "profile";

export default function Dashboard({ email, profile, onProfileUpdate }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<TabType>("posts");
  const [logoutLoading, setLogoutLoading] = useState(false);

  const handleLogout = async () => {
    try {
      setLogoutLoading(true);
      await signOut();
      window.location.reload();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Socil Dashboard</h1>
            <p className="text-sm text-gray-600 mt-1">Signed in as {email}</p>
          </div>
          <button
            onClick={handleLogout}
            disabled={logoutLoading}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-400 transition text-sm font-medium"
          >
            {logoutLoading ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-8" aria-label="Tabs">
            {[
              { id: "posts", label: "Posts" },
              { id: "comments", label: "Comments" },
              { id: "profile", label: "Profile" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                  activeTab === tab.id
                    ? "border-indigo-500 text-indigo-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === "posts" && <PostsTab />}
        {activeTab === "comments" && <CommentsTab />}
        {activeTab === "profile" && (
          <ProfileTab 
            profile={profile} 
            onProfileUpdate={onProfileUpdate}
          />
        )}
      </div>
    </div>
  );
}
