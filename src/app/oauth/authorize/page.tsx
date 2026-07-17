"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import { useAuthStore } from "@/hooks/use-auth-store";

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

function AuthorizeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuthStore();
  const isClient = useIsClient();
  const [loading, setLoading] = useState(false);

  const clientId = searchParams.get("client_id") || "mcp-default-client";
  const redirectUri = searchParams.get("redirect_uri");
  const state = searchParams.get("state");
  const codeChallenge = searchParams.get("code_challenge");
  const codeChallengeMethod = searchParams.get("code_challenge_method");

  useEffect(() => {
    if (isClient && !user) {
      const currentUrl = encodeURIComponent(window.location.href);
      router.push(`/login?callbackUrl=${currentUrl}`);
    }
  }, [isClient, user, router]);

  const handleAuthorize = async () => {
    if (!user || !redirectUri) return;

    setLoading(true);
    try {
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          clientId,
          codeChallenge,
          codeChallengeMethod,
        }),
      });

      const data = await res.json();
      if (data.code) {
        const url = new URL(redirectUri);
        url.searchParams.set("code", data.code);
        if (state) url.searchParams.set("state", state);
        window.location.href = url.toString();
      } else {
        alert("Gagal authorize: " + (data.error || "Unknown error"));
      }
    } catch (error) {
      console.error(error);
      alert("Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  if (!isClient || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto" />
          <p className="mt-4 text-on-surface-variant text-sm">
            {!isClient ? "Memuat..." : "Mengalihkan ke login..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-12 relative overflow-hidden">
      <div className="absolute inset-0 -z-10 opacity-[0.04] pointer-events-none">
        <div className="w-full h-full bg-[radial-gradient(#16a34a_0.5px,transparent_0.5px)] bg-[length:24px_24px]" />
      </div>

      <div className="max-w-md w-full space-y-6 bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant shadow-sm">
        <div className="text-center">
          <div className="flex justify-center items-center gap-3 mb-4">
            <Image
              src="/logo.png"
              alt="Koding Keliling"
              width={40}
              height={40}
              className="rounded-xl object-contain"
            />
            <span className="text-lg font-bold text-primary">
              Finance Koding Keliling
            </span>
          </div>
          <h2 className="text-2xl font-bold text-on-surface">
            Izinkan Akses MCP
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Aplikasi{" "}
            <span className="font-semibold text-secondary">{clientId}</span>{" "}
            ingin mengakses akun Finance Anda.
          </p>
        </div>

        {!redirectUri ? (
          <div className="text-center p-4 bg-red-50 rounded-xl border border-red-100">
            <p className="text-sm text-red-800 font-bold">
              Permintaan OAuth tidak valid
            </p>
            <p className="text-xs text-red-600 mt-1">redirect_uri hilang.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-secondary-container/40 rounded-xl border border-outline-variant">
              <p className="text-sm text-on-surface font-semibold">Izin:</p>
              <ul className="mt-2 text-xs text-on-surface-variant list-disc list-inside space-y-1">
                <li>Melihat laporan dan statistik keuangan</li>
                <li>Membuat dan memperbarui laporan</li>
                <li>Mengelola kategori (jika ADMIN)</li>
              </ul>
            </div>

            <div className="flex flex-col space-y-3">
              <button
                onClick={handleAuthorize}
                disabled={loading}
                className="w-full py-3 px-4 text-sm font-bold rounded-xl text-on-primary bg-primary hover:bg-primary-container transition-colors disabled:opacity-50"
              >
                {loading ? "Mengizinkan..." : "Izinkan"}
              </button>
              <button
                onClick={() => router.back()}
                className="w-full py-3 px-4 text-sm font-medium rounded-xl text-on-surface bg-surface border border-outline-variant hover:bg-surface-container transition-colors"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}

        <p className="text-center text-xs text-on-surface-variant">
          Login sebagai{" "}
          <span className="font-medium text-on-surface">{user.email}</span>
        </p>
      </div>
    </main>
  );
}

export default function AuthorizePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Memuat...
        </div>
      }
    >
      <AuthorizeContent />
    </Suspense>
  );
}
