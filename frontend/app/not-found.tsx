"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex flex-col items-center justify-center p-4">
      <div className="flex flex-col items-center justify-center text-center w-full max-w-[400px]">
        
        <div className="font-sans text-[16px] font-semibold text-[#1A1A18] mb-12">
          SentinelIQ
        </div>

        <div className="font-mono text-[96px] font-bold text-[#E3DFD8] leading-none mb-6">
          404
        </div>

        <h1 className="font-sans text-[20px] font-semibold text-[#1A1A18] mb-4">
          Page not found.
        </h1>

        <p className="font-sans text-[14px] text-text-secondary max-w-[360px] mx-auto mb-8 leading-[1.6]">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>

        <div className="flex items-center justify-center gap-4">
          <Link href="/dashboard" className="inline-flex min-h-[44px] items-center rounded-btn bg-navy px-4 py-3 font-sans text-[14px] font-semibold text-white transition-colors hover:bg-[#142848] active:bg-[#0E1E38]">
            Go to Dashboard
          </Link>
          <button type="button" onClick={() => router.back()} className="font-sans text-[14px] text-text-secondary hover:text-text-primary transition-colors">
            Back
          </button>
          <Link href="/" className="font-sans text-[14px] text-navy hover:underline">Home</Link>
        </div>

      </div>
    </div>
  );
}
