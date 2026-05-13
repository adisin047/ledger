"use client";

import { useRouter } from "next/navigation";

export function ClickOutsideBack({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div
      className="min-h-[80vh] grid place-items-center relative cursor-default"
      onClick={() => router.back()}
    >
      <div onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
