"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuthStore } from "@/hooks/use-auth-store";
import Image from "next/image";

function AuthorizeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const clientId = searchParams.get("client_id") || "mcp-default-client";
  const redirectUri = searchParams.get("redirect_uri");
  const state = searchParams.get("state");
  const codeChallenge = searchParams.get("code_challenge");
  const codeChallengeMethod = searchParams.get("code_challenge_method");

  useEffect(() => {
    if (isHydrated && !user) {
      const currentUrl = encodeURIComponent(window.location.href);
      router.push(`/login?callbackUrl=${currentUrl}`);
    }
  }, [isHydrated, user, router]);

  const handleAuthorize = async () => {
    if (!user || !redirectUri) return;
    setLoading(true);
    try {
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, clientId, codeChallenge, codeChallengeMethod }),
      });

      const data = await res.json();
      if (data.code) {
        const url = new URL(redirectUri);
        url.searchParams.set("code", data.code);
        if (state) url.searchParams.set("state", state);
        window.location.href = url.toString();
      } else {
        alert("Otorisasi gagal: " + (data.error || "Unknown error"));
      }
    } catch (error) {
      alert("Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  if (!isHydrated || (!user && isHydrated)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-on-surface-variant">
          <span className="material-symbols-outlined text-4xl animate-spin">progress_activity</span>
          <p className="text-sm">{!isHydrated ? "Memuat..." : "Mengarahkan ke halaman login..."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background py-12 px-4">
      <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 shadow-sm">
        <div className="text-center mb-6">
          <Image src="/logo.png" alt="Koding Keliling" width={56} height={56} className="mx-auto rounded-xl object-contain mb-3" />
          <h2 className="text-xl font-bold text-on-surface">Izinkan Akses</h2>
          <p className="text-sm text-on-surface-variant mt-1">
            Aplikasi <span className="font-semibold text-primary">{clientId}</span> ingin mengakses akun Anda
          </p>
        </div>

        {!redirectUri ? (
          <div className="p-4 bg-error-container rounded-xl text-center">
            <p className="text-sm text-error font-bold">Permintaan OAuth tidak valid</p>
            <p className="text-xs text-on-error-container mt-1">redirect_uri tidak ditemukan.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-surface-container rounded-xl border border-outline-variant">
              <p className="text-sm font-semibold text-on-surface mb-2">Izin yang diminta:</p>
              <ul className="text-xs text-on-surface-variant space-y-1">
                <li className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-base">check_circle</span>
                  Lihat laporan keuangan Anda
                </li>
                <li className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-base">check_circle</span>
                  Buat dan kelola laporan keuangan
                </li>
                <li className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-base">check_circle</span>
                  Akses data statistik keuangan
                </li>
              </ul>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={handleAuthorize}
                disabled={loading}
                className="w-full py-2.5 px-4 bg-primary text-on-primary rounded-xl text-sm font-bold hover:bg-primary-container transition-colors disabled:opacity-50"
              >
                {loading ? "Memproses..." : "Izinkan Akses"}
              </button>
              <button
                onClick={() => router.back()}
                className="w-full py-2.5 px-4 border border-outline-variant text-on-surface-variant bg-surface rounded-xl text-sm font-medium hover:bg-surface-container transition-colors"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}

        {user && (
          <p className="mt-4 text-center text-xs text-on-surface-variant">
            Masuk sebagai <span className="font-medium text-on-surface">{user.email}</span>
          </p>
        )}
      </div>
    </div>
  );
}

export default function AuthorizePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Memuat...</div>}>
      <AuthorizeContent />
    </Suspense>
  );
}
