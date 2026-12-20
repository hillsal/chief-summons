import { useEffect, useState } from 'react';
import { api } from './api';
import type { Palace } from './types';

let cache: Palace[] | null = null;
export function usePalaces() {
  const [palaces, setPalaces] = useState<Palace[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    api.get<Palace[]>('/public/palaces').then((p) => {
      cache = p;
      setPalaces(p);
    });
  }, []);
  return palaces;
}
