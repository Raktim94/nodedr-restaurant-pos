"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

interface CspNonceContextType {
  nonce: string | null;
}

const CspNonceContext = createContext<CspNonceContextType>({ nonce: null });

export function CspNonceProvider({ children, nonce }: { children: ReactNode; nonce: string }) {
  return (
    <CspNonceContext.Provider value={{ nonce }}>
      {children}
    </CspNonceContext.Provider>
  );
}

export function useCspNonce(): string | null {
  const context = useContext(CspNonceContext);
  if (!context) {
    throw new Error("useCspNonce must be used within a CspNonceProvider");
  }
  return context.nonce;
}

// Hook for inline scripts that need the nonce
export function useCspNonceAttribute(): { nonce: string } | undefined {
  const nonce = useCspNonce();
  return nonce ? { nonce } : undefined;
}