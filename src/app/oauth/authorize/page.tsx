"use client";

import { useEffect, useState, Suspense, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import { useAuthStore } from "@/hooks/use-auth-store";

function useIsHydrated() {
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
  const [loading, setLoading] = useState(false);
  const isHydrated = useIsHydrated();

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

  if (!isHydrated || (!user && isHydrated)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-on-surface-variant">
            {!isHydrated ? "Memuat..." : "Mengalihkan ke login..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background py-12 px-4">
      <div className="absolute inset-0 -z-10 opacity-[0.04] pointer-events-none">
        <div className="w-full h-full bg-[radial-gradient(#16a34a_0.5px,transparent_0.5px)] bg-[length:24px_24px]"></div>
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
            <div className="text-left">
              <h1 className="text-lg font-bold text-primary leading-none">
                Finance Koding Keliling
              </h1>
              <p className="text-xs text-on-surface-variant">MCP Authorization</p>
            </div>
          </div>
          <h2 className="text-xl font-semibold text-on-surface">
            Izinkan akses aplikasi
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Aplikasi{" "}
            <span className="font-semibold text-secondary">{clientId}</span>{" "}
            ingin mengakses akun laporan keuangan Anda.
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
            <div className="p-4 bg-secondary-container/30 rounded-xl border border-outline-variant">
              <p className="text-sm text-on-surface font-semibold">Izin yang diminta:</p>
              <ul className="mt-2 text-xs text-on-surface-variant list-disc list-inside space-y-1">
                <li>Melihat statistik & laporan keuangan</li>
                <li>Membuat dan memperbarui laporan</li>
                <li>Mengelola status laporan (sesuai peran)</li>
              </ul>
            </div>

            <div className="flex flex-col space-y-3">
              <button
                onClick={handleAuthorize}
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl text-sm font-bold text-on-primary bg-primary hover:bg-primary-container disabled:opacity-50 transition-colors"
              >
                {loading ? "Mengotorisasi..." : "Izinkan"}
              </button>
              <button
                onClick={() => router.back()}
                className="w-full py-3 px-4 rounded-xl text-sm font-medium text-on-surface border border-outline-variant bg-surface hover:bg-surface-container transition-colors"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}

        {user && (
          <p className="text-center text-xs text-on-surface-variant">
            Masuk sebagai{" "}
            <span className="font-medium text-on-surface">{user.email}</span>
          </p>
        )}
      </div>
    </div>
  );
}

export default function AuthorizePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          Memuat...
        </div>
      }
    >
      <AuthorizeContent />
    </Suspense>
  );
}
