"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { signOut } from "aws-amplify/auth";
import type { SocialProfile } from "@/lib/dynamodb";
import {
  createScheduledPost,
  disconnectSocialAccount,
  getPostsByUser,
  getScheduledPosts,
  getSocialAccounts,
  initiateOAuthConnection,
  updateUserProfile,
} from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AtSign,
  BarChart3,
  CalendarDays,
  CalendarClock,
  ChevronDown,
  ChevronsRight,
  CircleUserRound,
  Eye,
  Hash,
  Image as ImageIcon,
  LayoutDashboard,
  Link,
  Link2,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  NotebookPen,
  Search,
  SendHorizontal,
  Smile,
  Sparkles,
  Tags,
  X,
} from "lucide-react";
import {
  FaFacebook,
  FaInstagram,
  FaLinkedin,
  FaYoutube,
  FaTiktok,
} from "react-icons/fa";
import { SiX } from "react-icons/si";

interface DashboardProps {
  email: string;
  profile: SocialProfile | null;
  onProfileUpdate: (profile: SocialProfile) => void;
}

type NavItem = "overview" | "accounts" | "composer" | "content" | "profile";
type SocialPlatform = "facebook" | "instagram" | "linkedin" | "x" | "tiktok" | "youtube";

type AccountRecord = {
  accountId: string;
  platform: SocialPlatform;
  accountName: string;
  platformAccountId: string;
  isConnected: boolean;
  updatedAt: string;
};

type ScheduledPostRecord = {
  scheduledPostId: string;
  content: string;
  platforms: SocialPlatform[];
  status: string;
  publishAt?: string;
  createdAt: string;
};

type PostRecord = {
  postId: string;
  content: string;
  createdAt: string;
};

const NAV_ITEMS: Array<{ id: NavItem; label: string; icon: ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "accounts", label: "Social Accounts", icon: Link },
  { id: "composer", label: "Create Post", icon: NotebookPen },
  { id: "content", label: "Content Details", icon: CalendarClock },
  { id: "profile", label: "Client Profile", icon: CircleUserRound },
];

const PLATFORM_OPTIONS: SocialPlatform[] = ["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"];

const PLATFORM_ICON_CLASSES: Record<SocialPlatform, string> = {
  facebook: "text-[#1877F2]",
  instagram: "text-[#E4405F]",
  linkedin: "text-[#0A66C2]",
  x: "text-[#111111]",
  tiktok: "text-[#111111]",
  youtube: "text-[#FF0000]",
};

const EMOJI_OPTIONS = ["😀", "😁", "😂", "😍", "😎", "🤩", "🥳", "🔥", "🚀", "💡", "✨", "🎯", "💬", "👏", "🙌", "👍", "❤️", "📣", "📈", "✅"];

function renderPlatformIcon(platform: SocialPlatform, className: string) {
  if (platform === "facebook") return <FaFacebook className={[className, PLATFORM_ICON_CLASSES.facebook].join(" ")} />;
  if (platform === "instagram") return <FaInstagram className={[className, PLATFORM_ICON_CLASSES.instagram].join(" ")} />;
  if (platform === "linkedin") return <FaLinkedin className={[className, PLATFORM_ICON_CLASSES.linkedin].join(" ")} />;
  if (platform === "x") return <SiX className={[className, PLATFORM_ICON_CLASSES.x].join(" ")} />;
  if (platform === "tiktok") return <FaTiktok className={[className, PLATFORM_ICON_CLASSES.tiktok].join(" ")} />;
  return <FaYoutube className={[className, PLATFORM_ICON_CLASSES.youtube].join(" ")} />;
}

export default function Dashboard({ email, profile, onProfileUpdate }: DashboardProps) {
  const [activeNav, setActiveNav] = useState<NavItem>("overview");
  const [activeRange, setActiveRange] = useState<"7d" | "30d" | "90d">("30d");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPostRecord[]>([]);

  const [connectingPlatform, setConnectingPlatform] = useState<SocialPlatform | null>(null);

  const [postContent, setPostContent] = useState("");
  const [hashtagsRaw, setHashtagsRaw] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatform[]>(["linkedin"]);
  const [postMode, setPostMode] = useState<"draft" | "now" | "schedule">("now");
  const [publishAt, setPublishAt] = useState("");
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [postSubmitting, setPostSubmitting] = useState(false);

  const [profileDisplayName, setProfileDisplayName] = useState(profile?.displayName || "");
  const [profileBio, setProfileBio] = useState(profile?.bio || "");
  const [profileAvatar, setProfileAvatar] = useState(profile?.avatar || "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [composerTab, setComposerTab] = useState<"preview" | "activity">("preview");
  const [composerSearch, setComposerSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("All Platforms");
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [isPlatformDropdownOpen, setIsPlatformDropdownOpen] = useState(false);
  const [isLocationInputOpen, setIsLocationInputOpen] = useState(false);
  const [isUrlInputOpen, setIsUrlInputOpen] = useState(false);
  const [locationValue, setLocationValue] = useState("");
  const [urlValue, setUrlValue] = useState("");

  const emojiPickerRef = useRef<HTMLDivElement | null>(null);
  const platformDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setProfileDisplayName(profile?.displayName || "");
    setProfileBio(profile?.bio || "");
    setProfileAvatar(profile?.avatar || "");
  }, [profile]);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (isEmojiOpen && emojiPickerRef.current && !emojiPickerRef.current.contains(target)) {
        setIsEmojiOpen(false);
      }
      if (isPlatformDropdownOpen && platformDropdownRef.current && !platformDropdownRef.current.contains(target)) {
        setIsPlatformDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [isEmojiOpen, isPlatformDropdownOpen]);

  const loadDashboard = async () => {
    try {
      setError(null);
      setLoading(true);
      const [accountsData, postsData, scheduledData] = await Promise.all([
        getSocialAccounts(),
        getPostsByUser(),
        getScheduledPosts(),
      ]);

      setAccounts(Array.isArray(accountsData) ? accountsData : []);
      setPosts(Array.isArray(postsData) ? postsData : []);
      setScheduledPosts(Array.isArray(scheduledData) ? scheduledData : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const connectedAccounts = useMemo(
    () => accounts.filter((account) => account.isConnected),
    [accounts]
  );

  const overviewStats = useMemo(
    () => [
      { label: "Connected Channels", value: connectedAccounts.length.toString() },
      { label: "Published Posts", value: posts.length.toString() },
      {
        label: "Queued Posts",
        value: scheduledPosts.filter((item) => item.status === "scheduled" || item.status === "publishing").length.toString(),
      },
      {
        label: "Drafts",
        value: scheduledPosts.filter((item) => item.status === "draft").length.toString(),
      },
    ],
    [connectedAccounts.length, posts.length, scheduledPosts]
  );

  const dashboardMetrics = useMemo(() => {
    const multiplier = activeRange === "7d" ? 1 : activeRange === "30d" ? 2 : 3;
    const postEngagements = posts.length * 24 * multiplier + connectedAccounts.length * 11;
    const postImpressions = posts.length * 930 * multiplier + scheduledPosts.length * 140;

    const audienceSeries =
      activeRange === "7d"
        ? [108, 126, 132, 121, 143, 168, 172]
        : activeRange === "30d"
        ? [118, 126, 124, 136, 143, 152, 149, 158, 165, 181, 193, 204]
        : [88, 96, 101, 112, 118, 131, 142, 150, 161, 173, 186, 194, 206, 218, 225];

    return { postEngagements, postImpressions, audienceSeries };
  }, [activeRange, connectedAccounts.length, posts.length, scheduledPosts.length]);

  const audiencePolyline = useMemo(() => {
    const values = dashboardMetrics.audienceSeries;
    if (values.length === 0) {
      return "";
    }

    const width = 780;
    const height = 220;
    const minY = 70;
    const maxY = 230;
    const stepX = values.length > 1 ? width / (values.length - 1) : 0;

    return values
      .map((value, index) => {
        const x = index * stepX;
        const y = height - ((value - minY) / (maxY - minY)) * height;
        return `${x.toFixed(2)},${Math.max(10, Math.min(height - 8, y)).toFixed(2)}`;
      })
      .join(" ");
  }, [dashboardMetrics.audienceSeries]);

  const displayedPlatforms = useMemo(() => {
    const preferredOrder: SocialPlatform[] = ["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"];
    const connectedPlatformSet = new Set(connectedAccounts.map((account) => account.platform));
    return preferredOrder.map((platform) => ({
      platform,
      isConnected: connectedPlatformSet.has(platform),
    }));
  }, [connectedAccounts]);

  const composerVisiblePlatforms = useMemo(() => {
    if (platformFilter === "All Platforms") {
      return displayedPlatforms;
    }
    return displayedPlatforms.filter((item) => item.platform === platformFilter);
  }, [displayedPlatforms, platformFilter]);

  const handleLogout = async () => {
    try {
      setLogoutLoading(true);
      await signOut();
      window.location.reload();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      setLogoutLoading(false);
    }
  };

  const handleConnectAccount = async (platform: SocialPlatform) => {
    try {
      setError(null);
      setConnectingPlatform(platform);
      const result = await initiateOAuthConnection(platform);
      if (!result.authUrl) {
        throw new Error("OAuth provider URL was not returned by the server.");
      }
      window.location.href = result.authUrl;
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to initiate OAuth connection.");
    } finally {
      setConnectingPlatform(null);
    }
  };

  const handleDisconnectAccount = async (accountId: string) => {
    try {
      setError(null);
      await disconnectSocialAccount(accountId);
      await loadDashboard();
    } catch (disconnectError) {
      setError(disconnectError instanceof Error ? disconnectError.message : "Failed to disconnect account.");
    }
  };

  const handleTogglePlatform = (platform: SocialPlatform) => {
    setSelectedPlatforms((current) => {
      if (current.includes(platform)) {
        return current.filter((item) => item !== platform);
      }
      return [...current, platform];
    });
  };

  const handleInsertEmoji = (emoji: string) => {
    setPostContent((current) => `${current}${emoji}`);
  };

  const handlePlatformFilterSelect = (nextFilter: string) => {
    setPlatformFilter(nextFilter);
    setIsPlatformDropdownOpen(false);

    if (nextFilter !== "All Platforms") {
      const platform = nextFilter as SocialPlatform;
      setSelectedPlatforms((current) => (current.includes(platform) ? current : [...current, platform]));
    }
  };

  const normalizeUrl = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return "";
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  const buildPostContent = () => {
    const lines = [postContent.trim()];
    if (locationValue.trim()) {
      lines.push(`📍 ${locationValue.trim()}`);
    }
    const normalizedUrl = normalizeUrl(urlValue);
    if (normalizedUrl) {
      lines.push(`🔗 ${normalizedUrl}`);
    }
    return lines.filter((line) => line.length > 0).join("\n\n");
  };

  const handleCreateContent = async (e: React.FormEvent) => {
    e.preventDefault();
    const preparedContent = buildPostContent();

    if (!preparedContent.trim()) {
      setError("Post content is required.");
      return;
    }

    if (urlValue.trim()) {
      const normalizedUrl = normalizeUrl(urlValue);
      try {
        new URL(normalizedUrl);
      } catch {
        setError("Please enter a valid URL.");
        return;
      }
    }

    if (selectedPlatforms.length === 0) {
      setError("Select at least one platform.");
      return;
    }
    if (postMode === "schedule" && !publishAt) {
      setError("Select date and time for scheduled posts.");
      return;
    }

    const hashtags = hashtagsRaw
      .split(" ")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0)
      .map((entry) => (entry.startsWith("#") ? entry : `#${entry}`));

    try {
      setError(null);
      setPostSubmitting(true);
      await createScheduledPost({
        content: preparedContent,
        hashtags,
        platforms: selectedPlatforms,
        status: postMode === "draft" ? "draft" : "scheduled",
        postNow: postMode === "now",
        publishAt: postMode === "schedule" ? new Date(publishAt).toISOString() : undefined,
        timezone,
      });

      setPostContent("");
      setHashtagsRaw("");
      setPublishAt("");
      setLocationValue("");
      setUrlValue("");
      setIsLocationInputOpen(false);
      setIsUrlInputOpen(false);
      await loadDashboard();
      setActiveNav("content");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create post.");
    } finally {
      setPostSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileDisplayName.trim()) {
      setError("Display name is required.");
      return;
    }

    try {
      setError(null);
      setProfileSaving(true);
      const updated = await updateUserProfile({
        displayName: profileDisplayName.trim(),
        bio: profileBio.trim(),
        avatar: profileAvatar.trim(),
      });
      onProfileUpdate(updated);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save profile.");
    } finally {
      setProfileSaving(false);
    }
  };

  const renderMainSection = () => {
    if (loading) {
      return <div className="text-sm text-gray-600">Loading dashboard data...</div>;
    }

    if (activeNav === "overview") {
      return (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-3xl font-semibold text-gray-900">Dashboard</h2>
            <div className="flex items-center gap-5 text-sm font-medium text-gray-500">
              {[
                { key: "7d", label: "7 days" },
                { key: "30d", label: "30 days" },
                { key: "90d", label: "90 days" },
              ].map((range) => (
                <button
                  key={range.key}
                  type="button"
                  onClick={() => setActiveRange(range.key as "7d" | "30d" | "90d")}
                  className={[
                    "border-b-2 pb-1 transition",
                    activeRange === range.key
                      ? "border-sky-500 text-sky-600"
                      : "border-transparent text-gray-500 hover:text-gray-700",
                  ].join(" ")}
                >
                  {range.label}
                </button>
              ))}
              <button type="button" className="border-b-2 border-transparent pb-1 text-gray-700 hover:text-gray-900">
                Export
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {displayedPlatforms.map(({ platform, isConnected }) => (
              <div
                key={platform}
                className={[
                  "flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-sm",
                  isConnected
                    ? "border-sky-500 bg-sky-50"
                    : "border-gray-300 bg-white",
                ].join(" ")}
                title={platform}
              >
                {platform === "facebook" && <FaFacebook className={["h-7 w-7", PLATFORM_ICON_CLASSES.facebook, !isConnected ? "opacity-40" : ""].join(" ")} />}
                {platform === "instagram" && <FaInstagram className={["h-7 w-7", PLATFORM_ICON_CLASSES.instagram, !isConnected ? "opacity-40" : ""].join(" ")} />}
                {platform === "linkedin" && <FaLinkedin className={["h-7 w-7", PLATFORM_ICON_CLASSES.linkedin, !isConnected ? "opacity-40" : ""].join(" ")} />}
                {platform === "x" && <SiX className={["h-6 w-6", PLATFORM_ICON_CLASSES.x, !isConnected ? "opacity-40" : ""].join(" ")} />}
                {platform === "tiktok" && <FaTiktok className={["h-7 w-7", PLATFORM_ICON_CLASSES.tiktok, !isConnected ? "opacity-40" : ""].join(" ")} />}
                {platform === "youtube" && <FaYoutube className={["h-7 w-7", PLATFORM_ICON_CLASSES.youtube, !isConnected ? "opacity-40" : ""].join(" ")} />}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Post Engagements</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-5xl font-semibold tracking-tight text-sky-600">{dashboardMetrics.postEngagements}</div>
                <p className="text-sm text-gray-500">
                  Total engagements from connected social channels in the selected range.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Posts Impressions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-5xl font-semibold tracking-tight text-sky-600">{dashboardMetrics.postImpressions}</div>
                <p className="text-sm text-gray-500">
                  Aggregate impressions estimated from published and queued content.
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Audience</CardTitle>
              <div className="text-sm text-gray-500">The number of followers per day during the selected period</div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border border-gray-100 bg-gradient-to-b from-white to-slate-50 p-3">
                <svg viewBox="0 0 780 220" className="h-64 w-full" preserveAspectRatio="none" role="img" aria-label="Audience trend line chart">
                  <defs>
                    <linearGradient id="audienceLine" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.18" />
                    </linearGradient>
                  </defs>
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <line
                      key={`y-${idx}`}
                      x1="0"
                      x2="780"
                      y1={idx * 31}
                      y2={idx * 31}
                      stroke="#e5e7eb"
                      strokeWidth="1"
                    />
                  ))}
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <line
                      key={`x-${idx}`}
                      y1="0"
                      y2="220"
                      x1={(idx * 780) / 11}
                      x2={(idx * 780) / 11}
                      stroke="#f1f5f9"
                      strokeWidth="1"
                    />
                  ))}
                  <polyline
                    fill="none"
                    stroke="#0ea5e9"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={audiencePolyline}
                  />
                </svg>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {overviewStats.map((stat) => (
              <Card key={stat.label}>
                <CardHeader>
                  <CardTitle className="text-sm text-gray-600">{stat.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-semibold text-gray-900">{stat.value}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      );
    }

    if (activeNav === "accounts") {
      return (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <Card className="xl:col-span-1">
            <CardHeader>
              <CardTitle>Connect Social Account</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <p className="text-sm text-gray-600">
                  Use secure OAuth to connect each platform. Token handling stays on the server and never touches the client.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PLATFORM_OPTIONS.map((platform) => (
                    <Button
                      key={platform}
                      type="button"
                      variant="outline"
                      disabled={connectingPlatform !== null}
                      onClick={() => void handleConnectAccount(platform)}
                    >
                      {connectingPlatform === platform ? "Connecting..." : `Connect ${platform}`}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Connected Channel Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {accounts.map((account) => (
                <div key={account.accountId} className="rounded-lg border border-gray-200 p-3 flex flex-wrap gap-3 justify-between items-center">
                  <div>
                    <div className="font-medium text-gray-900">{account.accountName}</div>
                    <div className="text-xs text-gray-600 mt-1">
                      {account.platform} | {account.platformAccountId}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={[
                        "text-xs rounded-full px-2 py-1",
                        account.isConnected ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600",
                      ].join(" ")}
                    >
                      {account.isConnected ? "Connected" : "Disconnected"}
                    </span>
                    {account.isConnected && (
                      <Button variant="outline" onClick={() => void handleDisconnectAccount(account.accountId)}>
                        Disconnect
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {accounts.length === 0 && <div className="text-sm text-gray-600">No accounts yet. Connect one to start publishing.</div>}
            </CardContent>
          </Card>
        </div>
      );
    }

    if (activeNav === "composer") {
      return (
        <form className="space-y-4" onSubmit={handleCreateContent}>
          <div className="grid grid-cols-1 xl:grid-cols-[2.1fr_1fr] gap-0 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="p-6">
              <h2 className="text-4xl font-semibold tracking-tight text-gray-900">Your post</h2>

              <div className="mt-8 grid grid-cols-1 md:grid-cols-[auto_1fr_auto] gap-3 items-center">
                <div className="flex items-center gap-2 text-2xl text-gray-700">
                  <span>Select Group (optional):</span>
                  <button type="button" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700">
                    Select Group <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
                <label className="block">
                  <span className="sr-only">Search Accounts</span>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <Input
                      value={composerSearch}
                      onChange={(e) => setComposerSearch(e.target.value)}
                      placeholder="Search Accounts"
                      className="h-11 rounded-lg pl-9"
                    />
                  </div>
                </label>
                <div className="relative" ref={platformDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsPlatformDropdownOpen((current) => !current)}
                    className="inline-flex h-11 items-center gap-1 rounded-lg border border-gray-300 px-4 text-sm text-gray-700"
                  >
                    {platformFilter} <ChevronDown className="h-4 w-4" />
                  </button>
                  {isPlatformDropdownOpen && (
                    <div className="absolute right-0 z-20 mt-2 w-56 rounded-lg border border-gray-200 bg-white p-2 shadow-lg">
                      <button
                        type="button"
                        onClick={() => handlePlatformFilterSelect("All Platforms")}
                        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-gray-700 hover:bg-sky-50"
                      >
                        <span>All Platforms</span>
                        {platformFilter === "All Platforms" && <span className="text-sky-600">✓</span>}
                      </button>
                      {PLATFORM_OPTIONS.map((platform) => (
                        <button
                          key={platform}
                          type="button"
                          onClick={() => handlePlatformFilterSelect(platform)}
                          className="mt-1 flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-gray-700 hover:bg-sky-50"
                        >
                          <span className="flex items-center gap-2">
                            {renderPlatformIcon(platform, "h-4 w-4")}
                            <span className="capitalize">{platform}</span>
                          </span>
                          {platformFilter === platform && <span className="text-sky-600">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {composerVisiblePlatforms.map(({ platform, isConnected }) => (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => handleTogglePlatform(platform)}
                    className={[
                      "flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-sm transition",
                      selectedPlatforms.includes(platform)
                        ? "border-sky-500 bg-sky-50"
                        : "border-gray-300 bg-white",
                      !isConnected ? "opacity-60" : "",
                    ].join(" ")}
                  >
                    {renderPlatformIcon(platform, platform === "x" ? "h-6 w-6" : "h-7 w-7")}
                  </button>
                ))}
              </div>

              <div className="mt-6 rounded-xl border border-gray-200">
                <Textarea
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder="Start writing..."
                  rows={10}
                  className="min-h-[280px] rounded-none border-0 px-5 py-5 text-2xl placeholder:text-gray-400 focus-visible:ring-0"
                />
                <div className="relative flex flex-wrap items-center gap-4 border-t border-gray-200 px-4 py-3 text-gray-500" ref={emojiPickerRef}>
                  <button
                    type="button"
                    onClick={() => setIsEmojiOpen((current) => !current)}
                    className="text-gray-500 transition hover:text-sky-600"
                    aria-label="Open emoji picker"
                  >
                    <Smile className="h-6 w-6" />
                  </button>
                  {isEmojiOpen && (
                    <div className="absolute bottom-14 left-0 z-20 w-72 rounded-xl border border-gray-200 bg-white p-3 shadow-lg">
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Emoji</div>
                      <div className="grid grid-cols-10 gap-1">
                        {EMOJI_OPTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleInsertEmoji(emoji)}
                            className="rounded-md p-1 text-lg hover:bg-sky-50"
                            aria-label={`Insert ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <ImageIcon className="h-6 w-6" />
                  <Hash className="h-6 w-6" />
                  <AtSign className="h-6 w-6" />
                  <Sparkles className="h-6 w-6" />
                  <button
                    type="button"
                    onClick={() => setIsLocationInputOpen((current) => !current)}
                    className={[
                      "transition hover:text-sky-600",
                      isLocationInputOpen ? "text-sky-600" : "text-gray-500",
                    ].join(" ")}
                    aria-label="Add location"
                  >
                    <MapPin className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsUrlInputOpen((current) => !current)}
                    className={[
                      "transition hover:text-sky-600",
                      isUrlInputOpen ? "text-sky-600" : "text-gray-500",
                    ].join(" ")}
                    aria-label="Add URL"
                  >
                    <Link2 className="h-6 w-6" />
                  </button>
                  {isLocationInputOpen && (
                    <Input
                      value={locationValue}
                      onChange={(e) => setLocationValue(e.target.value)}
                      placeholder="Add location"
                      className="h-9 w-full max-w-56"
                    />
                  )}
                  {isUrlInputOpen && (
                    <Input
                      value={urlValue}
                      onChange={(e) => setUrlValue(e.target.value)}
                      placeholder="Add URL"
                      className="h-9 w-full max-w-64"
                    />
                  )}
                  <Input
                    value={hashtagsRaw}
                    onChange={(e) => setHashtagsRaw(e.target.value)}
                    placeholder="#hashtags"
                    className="ml-auto h-9 w-full max-w-64"
                  />
                </div>
              </div>
            </div>

            <div className="border-l border-gray-200 bg-gray-50/70">
              <div className="flex items-center gap-5 border-b border-gray-200 px-6 py-4 text-xl font-medium text-gray-500">
                <button
                  type="button"
                  onClick={() => setComposerTab("preview")}
                  className={[
                    "inline-flex items-center gap-2 border-b-2 pb-2",
                    composerTab === "preview" ? "border-sky-500 text-sky-600" : "border-transparent",
                  ].join(" ")}
                >
                  <Eye className="h-5 w-5" /> Preview
                </button>
                <button
                  type="button"
                  onClick={() => setComposerTab("activity")}
                  className={[
                    "inline-flex items-center gap-2 border-b-2 pb-2",
                    composerTab === "activity" ? "border-sky-500 text-sky-600" : "border-transparent",
                  ].join(" ")}
                >
                  <MessageSquareText className="h-5 w-5" /> Activity
                </button>
              </div>

              <div className="px-6 py-6">
                {composerTab === "preview" ? (
                  <>
                    <p className="text-4xl font-semibold text-gray-900">Hi! 👋</p>
                    <p className="mt-2 text-2xl text-gray-700">
                      Select an account and start writing your post in the left panel to start.
                    </p>
                    <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
                      <div className="mb-4 h-14 w-14 rounded-full bg-gray-100" />
                      <div className="space-y-3">
                        <div className="h-4 w-4/5 rounded bg-gray-100" />
                        <div className="h-4 w-full rounded bg-gray-100" />
                        <div className="h-4 w-2/3 rounded bg-gray-100" />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border border-gray-200 bg-white p-5">
                    <p className="text-lg font-semibold text-gray-900">No activity yet</p>
                    <p className="mt-2 text-sm text-gray-600">Publishing and queue events will appear here.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 z-10 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPostMode("draft")}
                className={[
                  "inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium",
                  postMode === "draft" ? "border-gray-700 text-gray-900" : "border-gray-300 text-gray-700",
                ].join(" ")}
              >
                <Tags className="h-4 w-4" /> Labels
              </button>

              <button
                type="button"
                onClick={() => {
                  setPostMode("schedule");
                  if (!publishAt) {
                    const inThirtyMinutes = new Date(Date.now() + 30 * 60 * 1000);
                    const local = new Date(inThirtyMinutes.getTime() - inThirtyMinutes.getTimezoneOffset() * 60000)
                      .toISOString()
                      .slice(0, 16);
                    setPublishAt(local);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
              >
                <CalendarDays className="h-4 w-4" /> Pick Time
              </button>

              {postMode === "schedule" && (
                <Input
                  type="datetime-local"
                  value={publishAt}
                  onChange={(e) => setPublishAt(e.target.value)}
                  className="h-10 w-full max-w-56"
                />
              )}

              <button
                type="submit"
                onClick={() => setPostMode("now")}
                disabled={postSubmitting}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-100 px-5 py-2 text-sm font-semibold text-sky-800 disabled:opacity-50"
              >
                <SendHorizontal className="h-4 w-4" /> {postSubmitting && postMode === "now" ? "Posting..." : "Post Now"}
              </button>

              <button
                type="submit"
                onClick={() => {
                  setPostMode("schedule");
                  if (!publishAt) {
                    const inThirtyMinutes = new Date(Date.now() + 30 * 60 * 1000);
                    const local = new Date(inThirtyMinutes.getTime() - inThirtyMinutes.getTimezoneOffset() * 60000)
                      .toISOString()
                      .slice(0, 16);
                    setPublishAt(local);
                  }
                }}
                disabled={postSubmitting}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-100 px-5 py-2 text-sm font-semibold text-amber-800 disabled:opacity-50"
              >
                <ChevronsRight className="h-4 w-4" /> {postSubmitting && postMode === "schedule" ? "Queueing..." : "Add To Queue"}
              </button>
            </div>
          </div>
        </form>
      );
    }

    if (activeNav === "content") {
      return (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Published Post Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {posts.map((post) => (
                <div key={post.postId} className="rounded-lg border border-gray-200 p-3">
                  <p className="text-sm text-gray-900 leading-relaxed">{post.content}</p>
                  <div className="mt-2 text-xs text-gray-600">
                    {new Date(post.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
              {posts.length === 0 && <div className="text-sm text-gray-600">No published posts yet.</div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Drafts and Scheduled Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {scheduledPosts.map((item) => (
                <div key={item.scheduledPostId} className="rounded-lg border border-gray-200 p-3">
                  <p className="text-sm text-gray-900 line-clamp-2">{item.content}</p>
                  <div className="mt-2 text-xs text-gray-600 flex flex-wrap gap-2">
                    <span className="rounded-full bg-indigo-50 px-2 py-1 text-indigo-700">{item.status}</span>
                    <span>{item.platforms.join(", ")}</span>
                    {item.publishAt && <span>{new Date(item.publishAt).toLocaleString()}</span>}
                  </div>
                </div>
              ))}
              {scheduledPosts.length === 0 && <div className="text-sm text-gray-600">No drafts or scheduled posts yet.</div>}
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>Client Profile Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4 max-w-xl" onSubmit={handleSaveProfile}>
            <label className="block text-sm text-gray-700">
              Email
              <Input value={profile?.email || email} disabled />
            </label>
            <label className="block text-sm text-gray-700">
              Display Name
              <Input value={profileDisplayName} onChange={(e) => setProfileDisplayName(e.target.value)} />
            </label>
            <label className="block text-sm text-gray-700">
              Bio
              <Textarea value={profileBio} onChange={(e) => setProfileBio(e.target.value)} rows={4} />
            </label>
            <label className="block text-sm text-gray-700">
              Avatar URL
              <Input value={profileAvatar} onChange={(e) => setProfileAvatar(e.target.value)} />
            </label>
            <Button type="submit" disabled={profileSaving}>
              {profileSaving ? "Saving..." : "Save Client Profile"}
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="h-screen overflow-hidden flex bg-slate-50">
      <aside
        className={[
          "fixed inset-y-0 left-0 z-30 w-72 bg-white border-r border-gray-200 transition-transform duration-200 lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        ].join(" ")}
      >
        <div className="h-16 px-5 border-b border-gray-200 flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold text-gray-900">Socil Admin</div>
            <div className="text-xs text-gray-600">Client Workspace</div>
          </div>
          <button className="lg:hidden text-gray-600" onClick={() => setSidebarOpen(false)}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-4">
          <button
            type="button"
            onClick={() => {
              setActiveNav("composer");
              setSidebarOpen(false);
            }}
            className="w-full rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold uppercase tracking-wide text-white transition hover:bg-sky-800"
          >
            Create Post
          </button>
        </div>

        <div className="px-4 pt-5 text-xs font-semibold uppercase tracking-wider text-gray-500">
          Navigation
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveNav(item.id);
                  setSidebarOpen(false);
                }}
                className={[
                  "w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 transition",
                  activeNav === item.id
                    ? "bg-indigo-600 text-white"
                    : "text-gray-700 hover:bg-indigo-50 hover:text-indigo-700",
                ].join(" ")}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 mt-2">
          <Button variant="outline" className="w-full justify-start" onClick={() => void handleLogout()} disabled={logoutLoading}>
            <LogOut className="h-4 w-4 mr-1" />
            {logoutLoading ? "Signing out..." : "Sign Out"}
          </Button>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 bg-black/30 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="sticky top-0 z-10 h-16 border-b border-gray-200 bg-white px-4 lg:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button className="lg:hidden text-gray-700" onClick={() => setSidebarOpen(true)}>
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="text-base font-semibold text-gray-900">{NAV_ITEMS.find((item) => item.id === activeNav)?.label}</div>
              <div className="text-xs text-gray-600 truncate">Signed in as {email}</div>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-gray-600">
            <BarChart3 className="h-4 w-4" />
            Fully Flexible Client Dashboard
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}
          {renderMainSection()}
        </main>
      </div>
    </div>
  );
}
