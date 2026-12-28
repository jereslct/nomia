import type { ReactNode } from "react";
import { toast as sonner } from "sonner";

// Misma firma que usaban las pantallas; por detras hay un solo sistema de avisos (Sonner).
type Toast = {
  title?: ReactNode;
  description?: ReactNode;
  variant?: "default" | "destructive";
};

function toast({ title, description, variant }: Toast) {
  const show = variant === "destructive" ? sonner.error : sonner;
  // Los errores quedan mas tiempo: suelen pedir que la persona haga algo.
  const id = show(title ?? description, { description: title ? description : undefined, duration: variant === "destructive" ? 10_000 : 5_000 });
  return { id, dismiss: () => sonner.dismiss(id) };
}

const api = { toast, dismiss: (id?: string | number) => sonner.dismiss(id), toasts: [] as { id: string; title?: ReactNode; description?: ReactNode; action?: ReactNode }[] };

function useToast() {
  return api;
}

export { useToast, toast };
