"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/hooks/use-auth-store";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/layout/sidebar";
import TopNav from "@/components/layout/top-nav";
import { SettingsSkeleton } from "@/components/ui/skeleton";

export default function SettingsPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) { router.push("/login"); return; }
    fetchApiKey();
  }, [user, router]);

  const fetchApiKey = async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/user/api-key", { headers: { "x-user-id": user.id } });
      const data = await res.json();
      setApiKey(data.apiKey);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const generateApiKey = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/user/api-key", { method: "POST", headers: { "x-user-id": user.id } });
      const data = await res.json();
      setApiKey(data.apiKey);
    } catch { /* ignore */ }
    finally { setGenerating(false); }
  };

  const copyToClipboard = () => {
    if (!apiKey) return;
    navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Sidebar />
        <main className="md:ml-64 min-h-screen pb-16 md:pb-0">
          <TopNav title="Pengaturan" />
          <div className="px-4 md:px-8 py-8">
            <SettingsSkeleton />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="md:ml-64 min-h-screen pb-16 md:pb-0">
        <TopNav title="Pengaturan" />
        <div className="px-4 md:px-8 py-8 max-w-3xl">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-on-background">Pengaturan</h2>
            <p className="text-on-surface-variant text-sm mt-1">Kelola konfigurasi akun dan integrasi</p>
          </div>

          {/* Profile */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 mb-6">
            <h3 className="text-base font-semibold text-on-surface mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">person</span>
              Profil Akun
            </h3>
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-on-primary text-xl font-bold">
                {(user?.name || user?.email || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-on-surface">{user?.name || 'Pengguna'}</p>
                <p className="text-sm text-on-surface-variant">{user?.email}</p>
                <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-medium">
                  {user?.role === 'ADMIN' ? 'Administrator' : 'User'}
                </span>
              </div>
            </div>
          </div>

          {/* MCP API Key */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6">
            <h3 className="text-base font-semibold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">key</span>
              MCP API Key
            </h3>
            <p className="text-sm text-on-surface-variant mb-5">
              Gunakan key ini untuk menghubungkan akun ke ChatGPT atau MCP client lainnya.
              Pilih <strong>API Key</strong> sebagai metode autentikasi dan tempelkan key di bawah.
            </p>

            <div className="flex items-stretch gap-2">
              <div className="flex-1 bg-surface-container p-3.5 rounded-xl border border-outline-variant font-mono text-sm break-all text-on-surface min-h-[48px] flex items-center">
                {apiKey ? (
                  <span>{apiKey}</span>
                ) : (
                  <span className="text-on-surface-variant italic">Belum ada API key</span>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {apiKey && (
                  <button
                    onClick={copyToClipboard}
                    className="px-4 py-2 border border-outline-variant rounded-xl text-sm text-on-surface hover:bg-surface-container transition-colors flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-base">{copied ? 'check' : 'content_copy'}</span>
                    {copied ? 'Disalin!' : 'Salin'}
                  </button>
                )}
                <button
                  onClick={generateApiKey}
                  disabled={generating}
                  className="px-4 py-2 bg-primary text-on-primary rounded-xl text-sm font-semibold hover:bg-primary-container transition-colors disabled:opacity-50 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-base">refresh</span>
                  {generating ? 'Membuat...' : apiKey ? 'Buat Ulang' : 'Buat Key'}
                </button>
              </div>
            </div>

            {apiKey && (
              <p className="mt-3 text-xs text-error flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">warning</span>
                Jangan bagikan key ini. Siapapun yang memilikinya dapat mengakses data Anda via MCP.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
