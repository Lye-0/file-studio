"use client";
import { useEffect } from "react";

export default function Offline() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch((error) =>
          console.warn("オフライン機能を開始できません", error),
        );
    } else {
      // Do not keep a previous production worker over the development server.
      void navigator.serviceWorker.getRegistration().then((registration) => {
        if (registration?.active?.scriptURL === location.origin + "/sw.js")
          return registration.unregister();
      });
    }
  }, []);
  return null;
}
