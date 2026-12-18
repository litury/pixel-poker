"use client";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { initializeHostAsync, SDK_SOURCE } from "./parts/host";

export default function Platform() {
  const router = useRouter();
  const started = useRef(false);

  async function initializeAsync() {
    if (started.current) return;
    started.current = true;
    try {
      const room = await initializeHostAsync(window);
      if (room && location.pathname === "/") router.replace("/room/" + room);
    } catch {
      started.current = false;
    }
  }

  return SDK_SOURCE ? <Script src={SDK_SOURCE} onReady={() => void initializeAsync()} /> : null;
}
