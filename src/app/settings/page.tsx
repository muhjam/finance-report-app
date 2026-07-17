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
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await fetch("/api/user/api-key", {
          headers: { "x-user-id": user.id },
        });
        const data = await res.json();
        if (!cancelled) setApiKey(data.apiKey);
      } catch (error) {
        console.error("Failed to fetch API Key", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, router]);

  const generateApiKey = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/user/api-key", {
        method: "POST",
        headers: { "x-user-id": user.id },
      });
      const data = await res.json();
      setApiKey(data.apiKey);
    } catch (error) {
      console.error("Failed to generate API Key", error);
    } finally {
      setGenerating(false);
    }
  };

  const copyKey = async () => {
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
              Kelola informasi akun dan koneksi MCP
            </p>
          </div>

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

          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6">
            <h3 className="text-base font-semibold text-on-surface mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">
                key
              </span>
              MCP API Key
            </h3>
            <p className="text-sm text-on-surface-variant mb-4">
              Alternatif autentikasi untuk klien MCP. Untuk ChatGPT, cukup
              gunakan URL{" "}
              <code className="text-xs bg-surface px-1.5 py-0.5 rounded">
                /api/mcp
              </code>{" "}
              dengan Authentication = None — login OAuth muncul otomatis saat
              tool dipanggil.
            </p>

            {loading ? (
              <p className="text-sm text-on-surface-variant">Memuat...</p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="flex-1 bg-surface p-3 rounded-xl border border-outline-variant font-mono text-xs break-all text-on-surface">
                    {apiKey || "Belum ada API Key."}
                  </div>
                  <div className="flex gap-2">
                    {apiKey && (
                      <button
                        onClick={copyKey}
                        className="px-4 py-2 text-sm font-medium rounded-xl border border-outline-variant hover:bg-surface transition-colors"
                      >
                        {copied ? "Tersalin" : "Salin"}
                      </button>
                    )}
                    <button
                      onClick={generateApiKey}
                      disabled={generating}
                      className="px-4 py-2 text-sm font-bold rounded-xl text-on-primary bg-primary hover:bg-primary-container transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {generating
                        ? "Membuat..."
                        : apiKey
                          ? "Regenerate"
                          : "Generate Key"}
                    </button>
                  </div>
                </div>
                {apiKey && (
                  <p className="text-xs text-red-600 font-medium">
                    Jaga kerahasiaan key ini. Siapa pun yang memilikinya dapat
                    mengakses data finance Anda via MCP.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
