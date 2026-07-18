"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/hooks/use-auth-store";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/layout/sidebar";
import TopNav from "@/components/layout/top-nav";

export default function SettingsPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }

    const load = async () => {
      const res = await fetch("/api/user/api-key", {
        headers: { "x-user-id": user.id },
      });
      if (res.ok) {
        const data = await res.json();
        setApiKey(data.apiKey);
      }
    };
    load();
  }, [user, router]);

  const handleGenerate = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/user/api-key", {
        method: "POST",
        headers: {
          "x-user-id": user.id,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ label: "mcp-default" }),
      });
      if (res.ok) {
        const data = await res.json();
        setApiKey(data.apiKey);
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!apiKey) return;
    await navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="md:ml-64 min-h-screen pb-16 md:pb-0">
        <TopNav title="Pengaturan" />
        <div className="px-4 md:px-8 py-8 max-w-3xl">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-on-background">Pengaturan</h2>
            <p className="text-on-surface-variant text-sm mt-1">
              Kelola informasi akun dan akses MCP
            </p>
          </div>

          {/* Profile */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 mb-6">
            <h3 className="text-base font-semibold text-on-surface mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">
                person
              </span>
              Profil Akun
            </h3>
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-on-primary text-xl font-bold">
                {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-on-surface">
                  {user?.name || "Pengguna"}
                </p>
                <p className="text-sm text-on-surface-variant">{user?.email}</p>
                <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-medium">
                  {user?.role === "ADMIN" ? "Administrator" : "User"}
                </span>
              </div>
            </div>
          </div>

          {/* MCP API Key */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6">
            <h3 className="text-base font-semibold text-on-surface mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">
                key
              </span>
              API Key MCP
            </h3>
            <p className="text-sm text-on-surface-variant mb-4">
              Alternatif autentikasi untuk MCP (Bearer token). Preferensi utama
              tetap OAuth Lazy Auth via ChatGPT.
            </p>

            <div className="p-3 rounded-xl bg-surface border border-outline-variant font-mono text-xs break-all text-on-surface mb-4">
              {apiKey || "Belum ada API Key yang digenerate."}
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleGenerate}
                disabled={generating}
                className="px-4 py-2 rounded-xl text-sm font-bold text-on-primary bg-primary hover:bg-primary-container disabled:opacity-50 transition-colors"
              >
                {generating
                  ? "Generating..."
                  : apiKey
                    ? "Regenerate Key"
                    : "Generate Key"}
              </button>
              {apiKey && (
                <button
                  onClick={handleCopy}
                  className="px-4 py-2 rounded-xl text-sm font-medium border border-outline-variant text-on-surface hover:bg-surface-container transition-colors"
                >
                  {copied ? "Tersalin!" : "Salin"}
                </button>
              )}
            </div>

            {apiKey && (
              <p className="mt-3 text-xs text-on-surface-variant">
                Server URL MCP:{" "}
                <code className="text-secondary">
                  {typeof window !== "undefined"
                    ? `${window.location.origin}/api/mcp`
                    : "/api/mcp"}
                </code>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
