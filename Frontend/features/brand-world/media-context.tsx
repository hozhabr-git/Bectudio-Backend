"use client";
import { createContext, useContext, type ReactNode } from "react";

export type BrandMediaAsset = {
  id: string; title: string; kind: string; description: string;
  width: number; height: number; duration: number;
  categories: string[]; mimeType: string; posterId: string | null;
};
const MediaContext = createContext<BrandMediaAsset[]>([]);
export function BrandMediaProvider({ assets, children }: { assets: BrandMediaAsset[]; children: ReactNode }) {
  return <MediaContext.Provider value={assets}>{children}</MediaContext.Provider>;
}
export function useBrandMedia() { return useContext(MediaContext); }
